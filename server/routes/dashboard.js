const express = require('express');
const { getDb } = require('../db');

const router = express.Router();

const MONTH_NAMES_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

function getTodayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysIso(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonth() {
  return getTodayIso().slice(0, 7);
}

function isValidMonth(month) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function shiftMonth(ym, offset) {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(ym) {
  const [year, month] = ym.split('-').map(Number);
  return `${MONTH_NAMES_PT[month - 1]}/${String(year).slice(2)}`;
}

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const requestedMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const month = isValidMonth(requestedMonth) ? requestedMonth : getCurrentMonth();
    const monthPattern = `${month}-%`;

    // 1. Saldo dinâmico das contas líquidas (exclui cartões de crédito)
    const accountRows = db
      .prepare(`
        SELECT
          a.id,
          a.name,
          a.type,
          a.initial_balance,
          a.credit_limit,
          a.closing_day,
          a.due_day,
          a.color,
          COALESCE((
            SELECT SUM(
              CASE
                WHEN t.type = 'income' AND t.account_id = a.id THEN t.amount
                WHEN t.type = 'expense' AND t.account_id = a.id THEN -t.amount
                WHEN t.type = 'transfer' AND t.account_id = a.id THEN -t.amount
                WHEN t.type = 'transfer' AND t.destination_account_id = a.id THEN t.amount
                ELSE 0
              END
            )
            FROM transactions t
            WHERE t.status = 'paid'
              AND (t.account_id = a.id OR t.destination_account_id = a.id)
          ), 0) AS movement
        FROM accounts a
        ORDER BY a.id ASC
      `)
      .all();

    const accountsSummary = accountRows.map((acc) => ({
      id: acc.id,
      name: acc.name,
      type: acc.type,
      color: acc.color,
      initialBalance: roundCurrency(acc.initial_balance),
      creditLimit: roundCurrency(acc.credit_limit),
      closingDay: acc.closing_day,
      dueDay: acc.due_day,
      currentBalance: roundCurrency(acc.initial_balance + acc.movement),
    }));

    const totalBalance = roundCurrency(
      accountsSummary
        .filter((acc) => acc.type !== 'credit_card')
        .reduce((sum, acc) => sum + acc.currentBalance, 0)
    );

    // 2. Receitas e Despesas do mês selecionado
    const monthlyTotals = db
      .prepare(`
        SELECT
          type,
          status,
          COALESCE(SUM(amount), 0) AS total
        FROM transactions
        WHERE type IN ('income', 'expense')
          AND COALESCE(invoice_month, substr(date, 1, 7)) = ?
        GROUP BY type, status
      `)
      .all(month);

    let monthIncomePaid = 0;
    let monthIncomePending = 0;
    let monthExpensePaid = 0;
    let monthExpensePending = 0;

    for (const row of monthlyTotals) {
      if (row.type === 'income' && row.status === 'paid') monthIncomePaid = row.total;
      if (row.type === 'income' && row.status === 'pending') monthIncomePending = row.total;
      if (row.type === 'expense' && row.status === 'paid') monthExpensePaid = row.total;
      if (row.type === 'expense' && row.status === 'pending') monthExpensePending = row.total;
    }

    const monthIncome = roundCurrency(monthIncomePaid + monthIncomePending);
    const monthExpense = roundCurrency(monthExpensePaid + monthExpensePending);
    const projectedBalance = roundCurrency(totalBalance + monthIncomePending - monthExpensePending);

    // 3. Despesas por categoria (gráfico de rosca)
    const categoryRows = db
      .prepare(`
        SELECT
          COALESCE(c.id, 0) AS category_id,
          COALESCE(c.name, 'Sem categoria') AS name,
          COALESCE(c.color, '#71717a') AS color,
          COALESCE(c.monthly_budget, 0) AS monthly_budget,
          COALESCE(SUM(t.amount), 0) AS total
        FROM transactions t
        LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.type = 'expense'
          AND COALESCE(t.invoice_month, substr(t.date, 1, 7)) = ?
        GROUP BY COALESCE(c.id, 0), COALESCE(c.name, 'Sem categoria'), COALESCE(c.color, '#71717a'), COALESCE(c.monthly_budget, 0)
        ORDER BY total DESC
      `)
      .all(month);

    const expensesByCategory = categoryRows.map((row) => ({
      categoryId: row.category_id,
      name: row.name,
      color: row.color,
      monthlyBudget: roundCurrency(row.monthly_budget),
      total: roundCurrency(row.total),
      percentOfTotal: monthExpense > 0 ? roundCurrency((row.total / monthExpense) * 100) : 0,
      percentOfBudget: row.monthly_budget > 0 ? roundCurrency((row.total / row.monthly_budget) * 100) : null,
    }));

    // 4. Comparativo Receitas vs. Despesas (últimos 6 meses até o mês selecionado)
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      months.push(shiftMonth(month, -i));
    }

    const rangeStart = months[0];
    const rangeEnd = months[months.length - 1];

    const comparisonRows = db
      .prepare(`
        SELECT
          COALESCE(invoice_month, substr(date, 1, 7)) AS ref_month,
          type,
          COALESCE(SUM(amount), 0) AS total
        FROM transactions
        WHERE type IN ('income', 'expense')
          AND COALESCE(invoice_month, substr(date, 1, 7)) BETWEEN ? AND ?
        GROUP BY ref_month, type
      `)
      .all(rangeStart, rangeEnd);

    const comparisonMap = new Map(
      months.map((m) => [m, { month: m, label: formatMonthLabel(m), income: 0, expense: 0, balance: 0 }])
    );

    for (const row of comparisonRows) {
      const entry = comparisonMap.get(row.ref_month);
      if (!entry) continue;
      if (row.type === 'income') entry.income = roundCurrency(row.total);
      if (row.type === 'expense') entry.expense = roundCurrency(row.total);
    }

    const monthlyComparison = months.map((m) => {
      const entry = comparisonMap.get(m);
      entry.balance = roundCurrency(entry.income - entry.expense);
      return entry;
    });

    // 5. Contas a vencer nos próximos 7 dias (pendentes)
    const todayIso = getTodayIso();
    const limitIso = addDaysIso(todayIso, 7);

    const upcomingBills = db
      .prepare(`
        SELECT
          t.id,
          t.description,
          t.amount,
          t.date,
          t.status,
          t.account_id,
          a.name AS account_name,
          a.color AS account_color,
          t.category_id,
          COALESCE(c.name, 'Sem categoria') AS category_name,
          COALESCE(c.color, '#71717a') AS category_color
        FROM transactions t
        JOIN accounts a ON a.id = t.account_id
        LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.type = 'expense'
          AND t.status = 'pending'
          AND t.date BETWEEN ? AND ?
        ORDER BY t.date ASC, t.id ASC
        LIMIT 20
      `)
      .all(todayIso, limitIso)
      .map((bill) => ({
        id: bill.id,
        description: bill.description,
        amount: roundCurrency(bill.amount),
        date: bill.date,
        status: bill.status,
        accountId: bill.account_id,
        accountName: bill.account_name,
        accountColor: bill.account_color,
        categoryId: bill.category_id,
        categoryName: bill.category_name,
        categoryColor: bill.category_color,
      }));

    // 6. Contagem rápida de lançamentos no mês (útil para estados vazios)
    const txCount = db
      .prepare(`SELECT COUNT(*) AS count FROM transactions WHERE date LIKE ?`)
      .get(monthPattern).count;

    res.json({
      month,
      today: todayIso,
      kpis: {
        totalBalance,
        monthIncome,
        monthIncomePaid: roundCurrency(monthIncomePaid),
        monthIncomePending: roundCurrency(monthIncomePending),
        monthExpense,
        monthExpensePaid: roundCurrency(monthExpensePaid),
        monthExpensePending: roundCurrency(monthExpensePending),
        projectedBalance,
      },
      expensesByCategory,
      monthlyComparison,
      upcomingBills,
      accountsSummary,
      transactionCountInMonth: txCount,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
