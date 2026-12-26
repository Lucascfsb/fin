const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { getDb } = require('../db');

const router = express.Router();

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function shiftMonth(ym, offset) {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function calculateInvoiceMonth(isoDate, account) {
  if (!account || account.type !== 'credit_card') return null;
  const baseMonth = isoDate.slice(0, 7);
  const day = Number(isoDate.slice(8, 10));
  const closingDay = Number(account.closing_day);
  if (!closingDay || !Number.isInteger(closingDay)) {
    return baseMonth;
  }
  return day > closingDay ? shiftMonth(baseMonth, 1) : baseMonth;
}

function normalizeDate(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim();

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return cleaned;
  }
  // DD/MM/YYYY
  const brMatch = cleaned.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  // OFX YYYYMMDD...
  const ofxMatch = cleaned.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofxMatch) {
    return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;
  }

  return null;
}

function normalizeAmount(raw) {
  if (raw === null || raw === undefined) return NaN;
  let str = String(raw).trim().replace(/[R$\s]/g, '');
  if (!str) return NaN;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');

  if (hasComma && hasDot) {
    // 1.234,56 -> 1234.56 (or 1,234.56 -> 1234.56)
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    str = str.replace(',', '.');
  }

  return Number(str);
}

function matchCategoryByRules(description, rules) {
  const upperDesc = String(description || '').toUpperCase();
  for (const rule of rules) {
    if (rule.keyword && upperDesc.includes(String(rule.keyword).toUpperCase())) {
      return rule.category_id;
    }
  }
  return null;
}

function parseOFX(content, rules) {
  const blocks = content.split(/<STMTTRN>/i).slice(1);
  const rows = [];

  for (const block of blocks) {
    const endIdx = block.search(/<\/STMTTRN>/i);
    const chunk = endIdx >= 0 ? block.slice(0, endIdx) : block;

    const getTag = (tag) => {
      const regex = new RegExp(`<${tag}>([^\\r\\n<]+)`, 'i');
      const match = chunk.match(regex);
      return match ? match[1].trim() : '';
    };

    const rawDate = getTag('DTPOSTED');
    const rawAmount = getTag('TRNAMT');
    const memo = getTag('MEMO') || getTag('NAME') || 'Transação OFX';

    const date = normalizeDate(rawDate);
    const signedAmount = normalizeAmount(rawAmount);

    if (!date || !Number.isFinite(signedAmount) || signedAmount === 0) continue;

    const type = signedAmount < 0 ? 'expense' : 'income';
    const description = memo.replace(/\s+/g, ' ').trim();

    rows.push({
      id: `ofx-${rows.length + 1}`,
      date,
      description,
      amount: roundCurrency(Math.abs(signedAmount)),
      type,
      status: 'paid',
      categoryId: matchCategoryByRules(description, rules),
      selected: true,
    });
  }

  return rows;
}

function splitCsvLine(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCSV(content, rules) {
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const sample = lines[0];
  const delimiter = (sample.match(/;/g) || []).length >= (sample.match(/,/g) || []).length ? ';' : ',';

  const firstCols = splitCsvLine(lines[0], delimiter).map((c) => c.toLowerCase());
  const looksLikeHeader = firstCols.some((c) =>
    ['data', 'date', 'valor', 'amount', 'descri', 'title', 'historico', 'memo'].some((k) =>
      c.includes(k)
    )
  );

  let dateIdx = 0;
  let descIdx = 1;
  let amountIdx = 2;
  let startLine = 0;

  if (looksLikeHeader) {
    startLine = 1;
    const foundDate = firstCols.findIndex((c) => c.includes('data') || c.includes('date'));
    const foundDesc = firstCols.findIndex(
      (c) =>
        c.includes('descri') ||
        c.includes('title') ||
        c.includes('hist') ||
        c.includes('memo') ||
        c.includes('estabelec')
    );
    const foundAmount = firstCols.findIndex(
      (c) => c.includes('valor') || c.includes('amount') || c.includes('quantia')
    );

    if (foundDate >= 0) dateIdx = foundDate;
    if (foundDesc >= 0) descIdx = foundDesc;
    if (foundAmount >= 0) amountIdx = foundAmount;
  }

  const rows = [];
  for (let i = startLine; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 3) continue;

    const date = normalizeDate(cols[dateIdx]);
    const signedAmount = normalizeAmount(cols[amountIdx]);
    const description = String(cols[descIdx] || 'Transação CSV').replace(/\s+/g, ' ').trim();

    if (!date || !Number.isFinite(signedAmount) || signedAmount === 0) continue;

    const type = signedAmount < 0 ? 'expense' : 'income';

    rows.push({
      id: `csv-${rows.length + 1}`,
      date,
      description,
      amount: roundCurrency(Math.abs(signedAmount)),
      type,
      status: 'paid',
      categoryId: matchCategoryByRules(description, rules),
      selected: true,
    });
  }

  return rows;
}

// ---------- CRUD import_rules ----------

router.get('/rules', (_req, res, next) => {
  try {
    const db = getDb();
    const rules = db
      .prepare(`
        SELECT r.id, r.keyword, r.category_id, c.name AS category_name, c.color AS category_color, c.type AS category_type
        FROM import_rules r
        JOIN categories c ON c.id = r.category_id
        ORDER BY r.keyword ASC
      `)
      .all()
      .map((r) => ({
        id: r.id,
        keyword: r.keyword,
        categoryId: r.category_id,
        categoryName: r.category_name,
        categoryColor: r.category_color,
        categoryType: r.category_type,
      }));

    res.json({ rules });
  } catch (err) {
    next(err);
  }
});

router.post('/rules', (req, res, next) => {
  try {
    const db = getDb();
    const keyword = typeof req.body?.keyword === 'string' ? req.body.keyword.trim().toUpperCase() : '';
    const categoryId = Number(req.body?.categoryId);

    if (!keyword) {
      return res.status(400).json({ error: 'A palavra-chave é obrigatória.' });
    }
    const category = Number.isInteger(categoryId)
      ? db.prepare('SELECT id, name, color, type FROM categories WHERE id = ?').get(categoryId)
      : null;
    if (!category) {
      return res.status(400).json({ error: 'Categoria inválida.' });
    }

    const result = db
      .prepare('INSERT INTO import_rules (keyword, category_id) VALUES (?, ?)')
      .run(keyword, categoryId);

    res.status(201).json({
      id: result.lastInsertRowid,
      keyword,
      categoryId,
      categoryName: category.name,
      categoryColor: category.color,
      categoryType: category.type,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/rules/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const existing = db.prepare('SELECT * FROM import_rules WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Regra não encontrada.' });
    }

    const keyword =
      typeof req.body?.keyword === 'string'
        ? req.body.keyword.trim().toUpperCase()
        : existing.keyword;
    const categoryId =
      req.body?.categoryId !== undefined ? Number(req.body.categoryId) : existing.category_id;

    if (!keyword) {
      return res.status(400).json({ error: 'A palavra-chave é obrigatória.' });
    }
    const category = db
      .prepare('SELECT id, name, color, type FROM categories WHERE id = ?')
      .get(categoryId);
    if (!category) {
      return res.status(400).json({ error: 'Categoria inválida.' });
    }

    db.prepare('UPDATE import_rules SET keyword = ?, category_id = ? WHERE id = ?').run(
      keyword,
      categoryId,
      id
    );

    res.json({
      id,
      keyword,
      categoryId,
      categoryName: category.name,
      categoryColor: category.color,
      categoryType: category.type,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/rules/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    db.prepare('DELETE FROM import_rules WHERE id = ?').run(id);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

// ---------- Importação OFX/CSV ----------

router.post('/import/preview', (req, res, next) => {
  try {
    const db = getDb();
    const { content = '', fileName = '' } = req.body || {};

    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Envie ou cole o conteúdo de um arquivo OFX ou CSV.' });
    }

    const rules = db.prepare('SELECT id, keyword, category_id FROM import_rules').all();
    const lowerName = String(fileName).toLowerCase();
    const isOfx = lowerName.endsWith('.ofx') || /<STMTTRN>/i.test(content) || /<OFX>/i.test(content);

    const items = isOfx ? parseOFX(content, rules) : parseCSV(content, rules);
    const matchedCount = items.filter((item) => item.categoryId !== null).length;

    res.json({
      format: isOfx ? 'OFX' : 'CSV',
      totalFound: items.length,
      matchedCount,
      items,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/import/commit', (req, res, next) => {
  try {
    const db = getDb();
    const { accountId, items = [] } = req.body || {};

    const accId = Number(accountId);
    const account = Number.isInteger(accId)
      ? db.prepare('SELECT * FROM accounts WHERE id = ?').get(accId)
      : null;

    if (!account) {
      return res.status(400).json({ error: 'Selecione uma conta de destino válida.' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Nenhum lançamento selecionado para importação.' });
    }

    const insertStmt = db.prepare(`
      INSERT INTO transactions (
        description, amount, date, type, status,
        account_id, destination_account_id, category_id, invoice_month
      )
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)
    `);

    let importedCount = 0;

    const commitTx = db.transaction(() => {
      for (const item of items) {
        const desc = String(item.description || '').trim();
        const amt = Number(item.amount);
        const date = normalizeDate(item.date);
        const type = item.type === 'income' ? 'income' : 'expense';
        const status = item.status === 'pending' ? 'pending' : 'paid';
        const catId =
          item.categoryId !== null && item.categoryId !== undefined && item.categoryId !== ''
            ? Number(item.categoryId)
            : null;

        if (!desc || !Number.isFinite(amt) || amt <= 0 || !date) continue;

        const invoiceMonth = calculateInvoiceMonth(date, account);
        insertStmt.run(desc, roundCurrency(amt), date, type, status, accId, catId, invoiceMonth);
        importedCount += 1;
      }
    });

    commitTx();

    res.status(201).json({
      importedCount,
      accountName: account.name,
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Backup DB & Export CSV ----------

router.get('/download-db', async (_req, res, next) => {
  const tempPath = path.join(os.tmpdir(), `financas-backup-${Date.now()}.db`);
  try {
    const db = getDb();
    await db.backup(tempPath);

    const today = new Date().toISOString().slice(0, 10);
    res.download(tempPath, `financas-backup-${today}.db`, () => {
      fs.unlink(tempPath, () => {});
    });
  } catch (err) {
    fs.unlink(tempPath, () => {});
    next(err);
  }
});

router.get('/export-csv', (_req, res, next) => {
  try {
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT
          t.id,
          t.date,
          t.description,
          t.type,
          t.status,
          t.amount,
          a.name AS account_name,
          da.name AS destination_account_name,
          COALESCE(c.name, '') AS category_name,
          COALESCE(t.invoice_month, '') AS invoice_month,
          t.installment_number,
          t.total_installments
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        LEFT JOIN accounts da ON da.id = t.destination_account_id
        LEFT JOIN categories c ON c.id = t.category_id
        ORDER BY t.date DESC, t.id DESC
      `)
      .all();

    const escapeCsv = (value) => {
      const str = value === null || value === undefined ? '' : String(value);
      if (str.includes(';') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const header = [
      'ID',
      'Data',
      'Descrição',
      'Tipo',
      'Status',
      'Valor',
      'Conta',
      'Conta Destino',
      'Categoria',
      'Mês Fatura',
      'Parcela',
    ].join(';');

    const lines = rows.map((row) => {
      const parcel =
        row.installment_number && row.total_installments
          ? `${row.installment_number}/${row.total_installments}`
          : '';
      const formattedAmount = Number(row.amount || 0)
        .toFixed(2)
        .replace('.', ',');

      return [
        row.id,
        row.date,
        row.description,
        row.type,
        row.status,
        formattedAmount,
        row.account_name,
        row.destination_account_name || '',
        row.category_name,
        row.invoice_month,
        parcel,
      ]
        .map(escapeCsv)
        .join(';');
    });

    const today = new Date().toISOString().slice(0, 10);
    const csvContent = `\uFEFF${[header, ...lines].join('\r\n')}`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="financas-lancamentos-${today}.csv"`);
    res.send(csvContent);
  } catch (err) {
    next(err);
  }
});

// Informações do banco local
router.get('/info', (_req, res, next) => {
  try {
    const db = getDb();
    const accountsCount = db.prepare('SELECT COUNT(*) AS c FROM accounts').get().c;
    const categoriesCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
    const transactionsCount = db.prepare('SELECT COUNT(*) AS c FROM transactions').get().c;
    const rulesCount = db.prepare('SELECT COUNT(*) AS c FROM import_rules').get().c;

    res.json({
      dbPath: db.name,
      offline: true,
      counts: {
        accounts: accountsCount,
        categories: categoriesCount,
        transactions: transactionsCount,
        importRules: rulesCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
