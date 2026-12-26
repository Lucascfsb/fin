const express = require('express');
const crypto = require('crypto');
const { getDb } = require('../db');

const router = express.Router();

const VALID_TYPES = new Set(['income', 'expense', 'transfer']);
const VALID_STATUS = new Set(['paid', 'pending']);

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function isValidDate(date) {
  return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date);
}

function isValidMonth(month) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function shiftMonth(ym, offset) {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function addMonthsToDate(isoDate, monthsToAdd) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const targetYear = year + Math.floor((month - 1 + monthsToAdd) / 12);
  const targetMonth = ((month - 1 + monthsToAdd) % 12 + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Calcula o mês da fatura (YYYY-MM) de um cartão de crédito a partir da data
 * da compra e do dia de fechamento (closing_day).
 */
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

function mapTransactionRow(row) {
  return {
    id: row.id,
    description: row.description,
    amount: roundCurrency(row.amount),
    date: row.date,
    type: row.type,
    status: row.status,
    accountId: row.account_id,
    accountName: row.account_name,
    accountType: row.account_type,
    accountColor: row.account_color,
    destinationAccountId: row.destination_account_id,
    destinationAccountName: row.destination_account_name,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categoryColor: row.category_color,
    invoiceMonth: row.invoice_month,
    installmentNumber: row.installment_number,
    totalInstallments: row.total_installments,
    installmentGroupId: row.installment_group_id,
  };
}

const BASE_SELECT = `
  SELECT
    t.*,
    a.name AS account_name,
    a.type AS account_type,
    a.color AS account_color,
    da.name AS destination_account_name,
    c.name AS category_name,
    c.color AS category_color
  FROM transactions t
  JOIN accounts a ON a.id = t.account_id
  LEFT JOIN accounts da ON da.id = t.destination_account_id
  LEFT JOIN categories c ON c.id = t.category_id
`;

// GET /api/transactions
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const { month, type, status, accountId, categoryId, search } = req.query;

    const conditions = [];
    const params = [];

    if (typeof month === 'string' && isValidMonth(month.trim())) {
      conditions.push(`COALESCE(t.invoice_month, substr(t.date, 1, 7)) = ?`);
      params.push(month.trim());
    }

    if (typeof type === 'string' && VALID_TYPES.has(type.trim())) {
      conditions.push('t.type = ?');
      params.push(type.trim());
    }

    if (typeof status === 'string' && VALID_STATUS.has(status.trim())) {
      conditions.push('t.status = ?');
      params.push(status.trim());
    }

    if (accountId !== undefined && accountId !== '') {
      const aid = Number(accountId);
      if (Number.isInteger(aid)) {
        conditions.push('(t.account_id = ? OR t.destination_account_id = ?)');
        params.push(aid, aid);
      }
    }

    if (categoryId !== undefined && categoryId !== '') {
      const cid = Number(categoryId);
      if (Number.isInteger(cid)) {
        conditions.push('t.category_id = ?');
        params.push(cid);
      }
    }

    if (typeof search === 'string' && search.trim()) {
      conditions.push('LOWER(t.description) LIKE LOWER(?)');
      params.push(`%${search.trim()}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = db
      .prepare(`${BASE_SELECT} ${whereClause} ORDER BY t.date DESC, t.id DESC`)
      .all(...params);

    const transactions = rows.map(mapTransactionRow);

    const totals = transactions.reduce(
      (acc, tx) => {
        if (tx.type === 'income') acc.income += tx.amount;
        if (tx.type === 'expense') acc.expense += tx.amount;
        return acc;
      },
      { income: 0, expense: 0 }
    );

    res.json({
      transactions,
      summary: {
        count: transactions.length,
        income: roundCurrency(totals.income),
        expense: roundCurrency(totals.expense),
        balance: roundCurrency(totals.income - totals.expense),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/transactions
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const {
      description,
      amount,
      date,
      type = 'expense',
      status = 'paid',
      accountId,
      destinationAccountId = null,
      categoryId = null,
      totalInstallments = 1,
      recurringMonths = 0,
    } = req.body || {};

    const cleanDescription = typeof description === 'string' ? description.trim() : '';
    if (!cleanDescription) {
      return res.status(400).json({ error: 'A descrição é obrigatória.' });
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'O valor deve ser maior que zero.' });
    }

    if (!isValidDate(date)) {
      return res.status(400).json({ error: 'Data inválida (use YYYY-MM-DD).' });
    }

    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ error: 'Tipo inválido (income, expense ou transfer).' });
    }

    if (!VALID_STATUS.has(status)) {
      return res.status(400).json({ error: 'Status inválido (paid ou pending).' });
    }

    const accId = Number(accountId);
    const account = Number.isInteger(accId)
      ? db.prepare('SELECT * FROM accounts WHERE id = ?').get(accId)
      : null;
    if (!account) {
      return res.status(400).json({ error: 'Conta selecionada não encontrada.' });
    }

    let resolvedDestId = null;
    if (type === 'transfer') {
      const destId = Number(destinationAccountId);
      const destAccount = Number.isInteger(destId)
        ? db.prepare('SELECT * FROM accounts WHERE id = ?').get(destId)
        : null;
      if (!destAccount) {
        return res.status(400).json({ error: 'Selecione a conta de destino para a transferência.' });
      }
      if (destId === accId) {
        return res.status(400).json({ error: 'A conta de destino deve ser diferente da conta de origem.' });
      }
      resolvedDestId = destId;
    }

    let resolvedCatId = null;
    if (type !== 'transfer' && categoryId !== null && categoryId !== undefined && categoryId !== '') {
      const cid = Number(categoryId);
      const cat = Number.isInteger(cid)
        ? db.prepare('SELECT id FROM categories WHERE id = ?').get(cid)
        : null;
      if (!cat) {
        return res.status(400).json({ error: 'Categoria não encontrada.' });
      }
      resolvedCatId = cid;
    }

    const installments = Math.max(1, Math.min(60, Math.floor(Number(totalInstallments) || 1)));
    const recurring = Math.max(0, Math.min(24, Math.floor(Number(recurringMonths) || 0)));

    const insertStmt = db.prepare(`
      INSERT INTO transactions (
        description, amount, date, type, status,
        account_id, destination_account_id, category_id,
        invoice_month, installment_number, total_installments, installment_group_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const createdIds = [];

    const createTx = db.transaction(() => {
      if (installments > 1 && type === 'expense') {
        const groupId = crypto.randomUUID();
        const perInstallment = roundCurrency(parsedAmount / installments);

        for (let k = 1; k <= installments; k += 1) {
          const txDate = addMonthsToDate(date, k - 1);
          const txAmount =
            k === installments
              ? roundCurrency(parsedAmount - perInstallment * (installments - 1))
              : perInstallment;
          const invoiceMonth = calculateInvoiceMonth(txDate, account);
          const txStatus = k === 1 ? status : 'pending';

          const result = insertStmt.run(
            `${cleanDescription} (${k}/${installments})`,
            txAmount,
            txDate,
            type,
            txStatus,
            accId,
            resolvedDestId,
            resolvedCatId,
            invoiceMonth,
            k,
            installments,
            groupId
          );
          createdIds.push(result.lastInsertRowid);
        }
      } else {
        const baseInvoiceMonth = calculateInvoiceMonth(date, account);
        const firstResult = insertStmt.run(
          cleanDescription,
          roundCurrency(parsedAmount),
          date,
          type,
          status,
          accId,
          resolvedDestId,
          resolvedCatId,
          baseInvoiceMonth,
          null,
          null,
          null
        );
        createdIds.push(firstResult.lastInsertRowid);

        if (recurring > 0) {
          const groupId = crypto.randomUUID();
          db.prepare('UPDATE transactions SET installment_group_id = ? WHERE id = ?').run(
            groupId,
            firstResult.lastInsertRowid
          );

          for (let m = 1; m <= recurring; m += 1) {
            const futureDate = addMonthsToDate(date, m);
            const futureInvoiceMonth = calculateInvoiceMonth(futureDate, account);
            const futureResult = insertStmt.run(
              cleanDescription,
              roundCurrency(parsedAmount),
              futureDate,
              type,
              'pending',
              accId,
              resolvedDestId,
              resolvedCatId,
              futureInvoiceMonth,
              null,
              null,
              groupId
            );
            createdIds.push(futureResult.lastInsertRowid);
          }
        }
      }
    });

    createTx();

    const placeholders = createdIds.map(() => '?').join(',');
    const createdRows = db
      .prepare(`${BASE_SELECT} WHERE t.id IN (${placeholders}) ORDER BY t.date ASC, t.id ASC`)
      .all(...createdIds)
      .map(mapTransactionRow);

    res.status(201).json({
      createdCount: createdRows.length,
      transactions: createdRows,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/transactions/:id
router.put('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Lançamento não encontrado.' });
    }

    const {
      description = existing.description,
      amount = existing.amount,
      date = existing.date,
      type = existing.type,
      status = existing.status,
      accountId = existing.account_id,
      destinationAccountId = existing.destination_account_id,
      categoryId = existing.category_id,
    } = req.body || {};

    const cleanDescription = typeof description === 'string' ? description.trim() : '';
    if (!cleanDescription) {
      return res.status(400).json({ error: 'A descrição é obrigatória.' });
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'O valor deve ser maior que zero.' });
    }

    if (!isValidDate(date)) {
      return res.status(400).json({ error: 'Data inválida (use YYYY-MM-DD).' });
    }
    if (!VALID_TYPES.has(type) || !VALID_STATUS.has(status)) {
      return res.status(400).json({ error: 'Tipo ou status inválido.' });
    }

    const accId = Number(accountId);
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accId);
    if (!account) {
      return res.status(400).json({ error: 'Conta não encontrada.' });
    }

    let resolvedDestId = null;
    if (type === 'transfer') {
      const destId = Number(destinationAccountId);
      if (!Number.isInteger(destId) || destId === accId) {
        return res.status(400).json({ error: 'Conta de destino inválida para transferência.' });
      }
      resolvedDestId = destId;
    }

    const resolvedCatId =
      type !== 'transfer' && categoryId !== null && categoryId !== undefined && categoryId !== ''
        ? Number(categoryId)
        : null;

    const invoiceMonth = calculateInvoiceMonth(date, account);

    db.prepare(`
      UPDATE transactions
      SET description = ?, amount = ?, date = ?, type = ?, status = ?,
          account_id = ?, destination_account_id = ?, category_id = ?, invoice_month = ?
      WHERE id = ?
    `).run(
      cleanDescription,
      roundCurrency(parsedAmount),
      date,
      type,
      status,
      accId,
      resolvedDestId,
      resolvedCatId,
      invoiceMonth,
      id
    );

    const updated = db.prepare(`${BASE_SELECT} WHERE t.id = ?`).get(id);
    res.json(mapTransactionRow(updated));
  } catch (err) {
    next(err);
  }
});

// PATCH /api/transactions/:id/status
router.patch('/:id/status', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Lançamento não encontrado.' });
    }

    const nextStatus =
      req.body?.status && VALID_STATUS.has(req.body.status)
        ? req.body.status
        : existing.status === 'paid'
        ? 'pending'
        : 'paid';

    db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run(nextStatus, id);
    const updated = db.prepare(`${BASE_SELECT} WHERE t.id = ?`).get(id);
    res.json(mapTransactionRow(updated));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/transactions/:id?scope=single|group
router.delete('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID inválido.' });
    }

    const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Lançamento não encontrado.' });
    }

    const scope = req.query.scope === 'group' ? 'group' : 'single';
    let deletedCount = 0;

    if (scope === 'group' && existing.installment_group_id) {
      const info = db
        .prepare('DELETE FROM transactions WHERE installment_group_id = ?')
        .run(existing.installment_group_id);
      deletedCount = info.changes;
    } else {
      const info = db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
      deletedCount = info.changes;
    }

    res.json({ deleted: true, deletedCount, id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
