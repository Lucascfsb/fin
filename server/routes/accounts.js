const express = require('express');
const { getDb } = require('../db');

const router = express.Router();

const VALID_ACCOUNT_TYPES = new Set(['checking', 'wallet', 'savings', 'credit_card']);

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonth() {
  return getTodayIso().slice(0, 7);
}

function isValidMonth(month) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function isValidDate(date) {
  return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date);
}

function normalizeDay(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 31) return NaN;
  return num;
}

function buildAccountPayload(db, acc, month) {
  const movementRow = db
    .prepare(`
      SELECT COALESCE(SUM(
        CASE
          WHEN t.type = 'income' AND t.account_id = ? THEN t.amount
          WHEN t.type = 'expense' AND t.account_id = ? THEN -t.amount
          WHEN t.type = 'transfer' AND t.account_id = ? THEN -t.amount
          WHEN t.type = 'transfer' AND t.destination_account_id = ? THEN t.amount
          ELSE 0
        END
      ), 0) AS movement
      FROM transactions t
      WHERE t.status = 'paid'
        AND (t.account_id = ? OR t.destination_account_id = ?)
    `)
    .get(acc.id, acc.id, acc.id, acc.id, acc.id, acc.id);

  const currentBalance = roundCurrency((acc.initial_balance || 0) + (movementRow?.movement || 0));

  const payload = {
    id: acc.id,
    name: acc.name,
    type: acc.type,
    initialBalance: roundCurrency(acc.initial_balance),
    creditLimit: roundCurrency(acc.credit_limit),
    closingDay: acc.closing_day,
    dueDay: acc.due_day,
    color: acc.color,
    currentBalance,
  };

  if (acc.type === 'credit_card') {
    const invoiceStats = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS charges,
          COALESCE(SUM(CASE WHEN type = 'expense' AND status = 'paid' THEN amount ELSE 0 END), 0) AS charges_paid,
          COALESCE(SUM(CASE WHEN type = 'expense' AND status = 'pending' THEN amount ELSE 0 END), 0) AS charges_pending,
          COUNT(CASE WHEN type = 'expense' THEN 1 END) AS item_count
        FROM transactions
        WHERE account_id = ?
          AND COALESCE(invoice_month, substr(date, 1, 7)) = ?
      `)
      .get(acc.id, month);

    const paymentsRow = db
      .prepare(`
        SELECT COALESCE(SUM(amount), 0) AS paid_amount
        FROM transactions
        WHERE type = 'transfer'
          AND destination_account_id = ?
          AND COALESCE(invoice_month, substr(date, 1, 7)) = ?
          AND status = 'paid'
      `)
      .get(acc.id, month);

    const allOpenRow = db
      .prepare(`
        SELECT
          COALESCE(SUM(CASE WHEN type = 'expense' AND account_id = ? THEN amount ELSE 0 END), 0) AS total_expenses,
          COALESCE(SUM(CASE WHEN type = 'transfer' AND destination_account_id = ? AND status = 'paid' THEN amount ELSE 0 END), 0) AS total_payments
        FROM transactions
        WHERE account_id = ? OR destination_account_id = ?
      `)
      .get(acc.id, acc.id, acc.id, acc.id);

    const invoiceCharges = roundCurrency(invoiceStats?.charges || 0);
    const invoicePayments = roundCurrency(paymentsRow?.paid_amount || 0);
    const invoiceRemaining = roundCurrency(Math.max(invoiceCharges - invoicePayments, 0));
    const creditUsed = roundCurrency(
      Math.max((allOpenRow?.total_expenses || 0) - (allOpenRow?.total_payments || 0), 0)
    );
    const creditAvailable = roundCurrency(Math.max(payload.creditLimit - creditUsed, 0));

    payload.invoiceMonth = month;
    payload.invoiceCharges = invoiceCharges;
    payload.invoiceChargesPaid = roundCurrency(invoiceStats?.charges_paid || 0);
    payload.invoiceChargesPending = roundCurrency(invoiceStats?.charges_pending || 0);
    payload.invoicePayments = invoicePayments;
    payload.invoiceRemaining = invoiceRemaining;
    payload.invoiceItemCount = invoiceStats?.item_count || 0;
    payload.invoiceStatus =
      invoiceCharges <= 0
        ? 'empty'
        : invoiceRemaining <= 0.009
        ? 'paid'
        : invoicePayments > 0
        ? 'partial'
        : 'open';
    payload.creditUsed = creditUsed;
    payload.creditAvailable = creditAvailable;
  }

  return payload;
}

// GET /api/accounts?month=YYYY-MM
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const requestedMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const month = isValidMonth(requestedMonth) ? requestedMonth : getCurrentMonth();

    const rows = db.prepare('SELECT * FROM accounts ORDER BY id ASC').all();
    const accounts = rows.map((acc) => buildAccountPayload(db, acc, month));

    const liquidBalance = roundCurrency(
      accounts
        .filter((acc) => acc.type !== 'credit_card')
        .reduce((sum, acc) => sum + acc.currentBalance, 0)
    );

    const totalInvoiceRemaining = roundCurrency(
      accounts
        .filter((acc) => acc.type === 'credit_card')
        .reduce((sum, acc) => sum + (acc.invoiceRemaining || 0), 0)
    );

    const totalCreditLimit = roundCurrency(
      accounts
        .filter((acc) => acc.type === 'credit_card')
        .reduce((sum, acc) => sum + (acc.creditLimit || 0), 0)
    );

    const totalCreditUsed = roundCurrency(
      accounts
        .filter((acc) => acc.type === 'credit_card')
        .reduce((sum, acc) => sum + (acc.creditUsed || 0), 0)
    );

    res.json({
      month,
      accounts,
      summary: {
        liquidBalance,
        totalInvoiceRemaining,
        totalCreditLimit,
        totalCreditUsed,
        totalCreditAvailable: roundCurrency(Math.max(totalCreditLimit - totalCreditUsed, 0)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/accounts/:id/invoices?month=YYYY-MM
router.get('/:id/invoices', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID de conta inválido.' });
    }

    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    if (!account) {
      return res.status(404).json({ error: 'Conta não encontrada.' });
    }
    if (account.type !== 'credit_card') {
      return res.status(400).json({ error: 'Esta conta não é um cartão de crédito.' });
    }

    const requestedMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const month = isValidMonth(requestedMonth) ? requestedMonth : getCurrentMonth();

    const items = db
      .prepare(`
        SELECT
          t.id,
          t.description,
          t.amount,
          t.date,
          t.type,
          t.status,
          t.invoice_month,
          t.installment_number,
          t.total_installments,
          COALESCE(c.name, 'Sem categoria') AS category_name,
          COALESCE(c.color, '#71717a') AS category_color
        FROM transactions t
        LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.account_id = ?
          AND t.type = 'expense'
          AND COALESCE(t.invoice_month, substr(t.date, 1, 7)) = ?
        ORDER BY t.date DESC, t.id DESC
      `)
      .all(id, month);

    const payments = db
      .prepare(`
        SELECT
          t.id,
          t.description,
          t.amount,
          t.date,
          t.status,
          a.name AS source_account_name
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        WHERE t.type = 'transfer'
          AND t.destination_account_id = ?
          AND COALESCE(t.invoice_month, substr(t.date, 1, 7)) = ?
        ORDER BY t.date DESC, t.id DESC
      `)
      .all(id, month);

    const monthRows = db
      .prepare(`
        SELECT DISTINCT COALESCE(invoice_month, substr(date, 1, 7)) AS inv_month
        FROM transactions
        WHERE (account_id = ? AND type = 'expense')
           OR (destination_account_id = ? AND type = 'transfer')
        ORDER BY inv_month DESC
      `)
      .all(id, id)
      .map((r) => r.inv_month);

    const accountSummary = buildAccountPayload(db, account, month);

    res.json({
      account: accountSummary,
      month,
      availableMonths: Array.from(new Set([month, ...monthRows])).sort().reverse(),
      items: items.map((item) => ({
        ...item,
        amount: roundCurrency(item.amount),
      })),
      payments: payments.map((p) => ({
        ...p,
        amount: roundCurrency(p.amount),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/accounts
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const {
      name,
      type = 'checking',
      initialBalance = 0,
      creditLimit = 0,
      closingDay = null,
      dueDay = null,
      color = '#38bdf8',
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome da conta é obrigatório.' });
    }
    if (!VALID_ACCOUNT_TYPES.has(type)) {
      return res.status(400).json({ error: 'Tipo de conta inválido.' });
    }

    const parsedInitial = Number(initialBalance);
    const parsedLimit = Number(creditLimit);
    if (!Number.isFinite(parsedInitial) || !Number.isFinite(parsedLimit) || parsedLimit < 0) {
      return res.status(400).json({ error: 'Valores financeiros inválidos.' });
    }

    const normalizedClosing = type === 'credit_card' ? normalizeDay(closingDay) : null;
    const normalizedDue = type === 'credit_card' ? normalizeDay(dueDay) : null;
    if (Number.isNaN(normalizedClosing) || Number.isNaN(normalizedDue)) {
      return res.status(400).json({ error: 'Dias de fechamento e vencimento devem estar entre 1 e 31.' });
    }

    const cleanColor = typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#38bdf8';

    const result = db
      .prepare(`
        INSERT INTO accounts (name, type, initial_balance, credit_limit, closing_day, due_day, color)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        cleanName,
        type,
        type === 'credit_card' ? 0 : roundCurrency(parsedInitial),
        type === 'credit_card' ? roundCurrency(parsedLimit) : 0,
        normalizedClosing,
        normalizedDue,
        cleanColor
      );

    const created = db.prepare('SELECT * FROM accounts WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(buildAccountPayload(db, created, getCurrentMonth()));
  } catch (err) {
    next(err);
  }
});

// PUT /api/accounts/:id
router.put('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID de conta inválido.' });
    }

    const existing = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Conta não encontrada.' });
    }

    const {
      name = existing.name,
      type = existing.type,
      initialBalance = existing.initial_balance,
      creditLimit = existing.credit_limit,
      closingDay = existing.closing_day,
      dueDay = existing.due_day,
      color = existing.color,
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome da conta é obrigatório.' });
    }
    if (!VALID_ACCOUNT_TYPES.has(type)) {
      return res.status(400).json({ error: 'Tipo de conta inválido.' });
    }

    const parsedInitial = Number(initialBalance);
    const parsedLimit = Number(creditLimit);
    if (!Number.isFinite(parsedInitial) || !Number.isFinite(parsedLimit) || parsedLimit < 0) {
      return res.status(400).json({ error: 'Valores financeiros inválidos.' });
    }

    const normalizedClosing = type === 'credit_card' ? normalizeDay(closingDay) : null;
    const normalizedDue = type === 'credit_card' ? normalizeDay(dueDay) : null;
    if (Number.isNaN(normalizedClosing) || Number.isNaN(normalizedDue)) {
      return res.status(400).json({ error: 'Dias de fechamento e vencimento devem estar entre 1 e 31.' });
    }

    const cleanColor = typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : existing.color;

    db.prepare(`
      UPDATE accounts
      SET name = ?, type = ?, initial_balance = ?, credit_limit = ?, closing_day = ?, due_day = ?, color = ?
      WHERE id = ?
    `).run(
      cleanName,
      type,
      type === 'credit_card' ? 0 : roundCurrency(parsedInitial),
      type === 'credit_card' ? roundCurrency(parsedLimit) : 0,
      normalizedClosing,
      normalizedDue,
      cleanColor,
      id
    );

    const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    res.json(buildAccountPayload(db, updated, getCurrentMonth()));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/accounts/:id
router.delete('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID de conta inválido.' });
    }

    const existing = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Conta não encontrada.' });
    }

    db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

// POST /api/accounts/:id/pay-invoice
router.post('/:id/pay-invoice', (req, res, next) => {
  try {
    const db = getDb();
    const cardId = Number(req.params.id);
    if (!Number.isInteger(cardId)) {
      return res.status(400).json({ error: 'ID do cartão inválido.' });
    }

    const card = db.prepare('SELECT * FROM accounts WHERE id = ?').get(cardId);
    if (!card || card.type !== 'credit_card') {
      return res.status(404).json({ error: 'Cartão de crédito não encontrado.' });
    }

    const {
      invoiceMonth = getCurrentMonth(),
      sourceAccountId,
      amount,
      date = getTodayIso(),
      description,
    } = req.body || {};

    if (!isValidMonth(invoiceMonth)) {
      return res.status(400).json({ error: 'Mês da fatura inválido (use YYYY-MM).' });
    }
    if (!isValidDate(date)) {
      return res.status(400).json({ error: 'Data de pagamento inválida (use YYYY-MM-DD).' });
    }

    const sourceId = Number(sourceAccountId);
    if (!Number.isInteger(sourceId)) {
      return res.status(400).json({ error: 'Selecione a conta de origem para pagar a fatura.' });
    }

    const sourceAccount = db.prepare('SELECT * FROM accounts WHERE id = ?').get(sourceId);
    if (!sourceAccount || sourceAccount.type === 'credit_card') {
      return res.status(400).json({ error: 'A conta de origem deve ser uma conta líquida válida.' });
    }

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ error: 'Informe um valor de pagamento maior que zero.' });
    }

    const paymentDescription =
      (typeof description === 'string' && description.trim()) ||
      `Pagamento fatura ${card.name} (${invoiceMonth})`;

    const payTx = db.transaction(() => {
      const insertResult = db
        .prepare(`
          INSERT INTO transactions (
            description, amount, date, type, status,
            account_id, destination_account_id, category_id, invoice_month
          )
          VALUES (?, ?, ?, 'transfer', 'paid', ?, ?, NULL, ?)
        `)
        .run(
          paymentDescription,
          roundCurrency(parsedAmount),
          date,
          sourceId,
          cardId,
          invoiceMonth
        );

      const updatedCardAfter = buildAccountPayload(db, card, invoiceMonth);
      if (updatedCardAfter.invoiceRemaining <= 0.009) {
        db.prepare(`
          UPDATE transactions
          SET status = 'paid'
          WHERE account_id = ?
            AND type = 'expense'
            AND status = 'pending'
            AND COALESCE(invoice_month, substr(date, 1, 7)) = ?
        `).run(cardId, invoiceMonth);
      }

      return insertResult.lastInsertRowid;
    });

    const transactionId = payTx();
    const updatedCard = buildAccountPayload(db, card, invoiceMonth);
    const updatedSource = buildAccountPayload(db, sourceAccount, invoiceMonth);

    res.status(201).json({
      transactionId,
      invoiceMonth,
      amount: roundCurrency(parsedAmount),
      card: updatedCard,
      sourceAccount: updatedSource,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
