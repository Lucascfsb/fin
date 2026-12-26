const express = require('express');
const { getDb } = require('../db');

const router = express.Router();

const VALID_TYPES = new Set(['income', 'expense']);

function roundCurrency(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function isValidMonth(month) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function createsCycle(db, categoryId, candidateParentId) {
  let current = candidateParentId;
  const visited = new Set([categoryId]);

  while (current !== null && current !== undefined) {
    if (visited.has(current)) return true;
    visited.add(current);
    const row = db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(current);
    current = row ? row.parent_id : null;
  }

  return false;
}

// GET /api/categories?month=YYYY-MM
router.get('/', (req, res, next) => {
  try {
    const db = getDb();
    const requestedMonth = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const month = isValidMonth(requestedMonth) ? requestedMonth : getCurrentMonth();

    const rows = db
      .prepare(`
        SELECT
          c.id,
          c.name,
          c.parent_id,
          c.type,
          c.monthly_budget,
          c.color,
          c.icon,
          COALESCE((
            SELECT SUM(t.amount)
            FROM transactions t
            WHERE t.category_id = c.id
              AND t.type = c.type
              AND COALESCE(t.invoice_month, substr(t.date, 1, 7)) = ?
          ), 0) AS own_spent,
          COALESCE((
            SELECT COUNT(*)
            FROM transactions t
            WHERE t.category_id = c.id
              AND COALESCE(t.invoice_month, substr(t.date, 1, 7)) = ?
          ), 0) AS tx_count
        FROM categories c
        ORDER BY c.type DESC, COALESCE(c.parent_id, c.id) ASC, c.parent_id IS NOT NULL ASC, c.name ASC
      `)
      .all(month, month);

    const childrenMap = new Map();
    for (const row of rows) {
      if (row.parent_id !== null) {
        const list = childrenMap.get(row.parent_id) || [];
        list.push(row);
        childrenMap.set(row.parent_id, list);
      }
    }

    const categories = rows.map((row) => {
      const children = childrenMap.get(row.id) || [];
      const ownSpent = roundCurrency(row.own_spent);
      const childrenSpent = roundCurrency(
        children.reduce((sum, child) => sum + Number(child.own_spent || 0), 0)
      );
      const totalSpent = roundCurrency(ownSpent + childrenSpent);
      const monthlyBudget = roundCurrency(row.monthly_budget);
      const percentOfBudget =
        monthlyBudget > 0 ? roundCurrency((totalSpent / monthlyBudget) * 100) : null;

      return {
        id: row.id,
        name: row.name,
        parentId: row.parent_id,
        type: row.type,
        monthlyBudget,
        color: row.color,
        icon: row.icon,
        ownSpent,
        childrenSpent,
        totalSpent,
        percentOfBudget,
        transactionCount: row.tx_count,
        subcategoryCount: children.length,
      };
    });

    const expenseSummary = categories
      .filter((c) => c.type === 'expense' && c.parentId === null)
      .reduce(
        (acc, c) => ({
          totalBudget: roundCurrency(acc.totalBudget + c.monthlyBudget),
          totalSpent: roundCurrency(acc.totalSpent + c.totalSpent),
        }),
        { totalBudget: 0, totalSpent: 0 }
      );

    res.json({
      month,
      categories,
      expenseSummary: {
        ...expenseSummary,
        percentOfBudget:
          expenseSummary.totalBudget > 0
            ? roundCurrency((expenseSummary.totalSpent / expenseSummary.totalBudget) * 100)
            : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/categories
router.post('/', (req, res, next) => {
  try {
    const db = getDb();
    const {
      name,
      parentId = null,
      type = 'expense',
      monthlyBudget = 0,
      color = '#6366f1',
      icon = 'tag',
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome da categoria é obrigatório.' });
    }
    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ error: 'Tipo de categoria inválido (income ou expense).' });
    }

    const parsedBudget = Number(monthlyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      return res.status(400).json({ error: 'O orçamento mensal deve ser maior ou igual a zero.' });
    }

    let resolvedParentId = null;
    if (parentId !== null && parentId !== undefined && parentId !== '') {
      const pid = Number(parentId);
      const parent = db.prepare('SELECT * FROM categories WHERE id = ?').get(pid);
      if (!parent) {
        return res.status(400).json({ error: 'Categoria pai não encontrada.' });
      }
      if (parent.type !== type) {
        return res.status(400).json({ error: 'A subcategoria deve ter o mesmo tipo da categoria pai.' });
      }
      resolvedParentId = pid;
    }

    const cleanColor = typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#6366f1';
    const cleanIcon = typeof icon === 'string' && icon.trim() ? icon.trim() : 'tag';

    const result = db
      .prepare(`
        INSERT INTO categories (name, parent_id, type, monthly_budget, color, icon)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        cleanName,
        resolvedParentId,
        type,
        type === 'expense' ? roundCurrency(parsedBudget) : 0,
        cleanColor,
        cleanIcon
      );

    const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({
      id: created.id,
      name: created.name,
      parentId: created.parent_id,
      type: created.type,
      monthlyBudget: roundCurrency(created.monthly_budget),
      color: created.color,
      icon: created.icon,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/categories/:id
router.put('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID de categoria inválido.' });
    }

    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Categoria não encontrada.' });
    }

    const {
      name = existing.name,
      parentId = existing.parent_id,
      type = existing.type,
      monthlyBudget = existing.monthly_budget,
      color = existing.color,
      icon = existing.icon,
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome da categoria é obrigatório.' });
    }
    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ error: 'Tipo de categoria inválido.' });
    }

    const parsedBudget = Number(monthlyBudget);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      return res.status(400).json({ error: 'O orçamento mensal deve ser maior ou igual a zero.' });
    }

    let resolvedParentId = null;
    if (parentId !== null && parentId !== undefined && parentId !== '') {
      const pid = Number(parentId);
      if (pid === id || createsCycle(db, id, pid)) {
        return res.status(400).json({ error: 'Hierarquia inválida: a categoria não pode ser pai de si mesma.' });
      }
      const parent = db.prepare('SELECT * FROM categories WHERE id = ?').get(pid);
      if (!parent) {
        return res.status(400).json({ error: 'Categoria pai não encontrada.' });
      }
      if (parent.type !== type) {
        return res.status(400).json({ error: 'A subcategoria deve ter o mesmo tipo da categoria pai.' });
      }
      resolvedParentId = pid;
    }

    const cleanColor = typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color) ? color : existing.color;
    const cleanIcon = typeof icon === 'string' && icon.trim() ? icon.trim() : existing.icon;

    db.prepare(`
      UPDATE categories
      SET name = ?, parent_id = ?, type = ?, monthly_budget = ?, color = ?, icon = ?
      WHERE id = ?
    `).run(
      cleanName,
      resolvedParentId,
      type,
      type === 'expense' ? roundCurrency(parsedBudget) : 0,
      cleanColor,
      cleanIcon,
      id
    );

    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    res.json({
      id: updated.id,
      name: updated.name,
      parentId: updated.parent_id,
      type: updated.type,
      monthlyBudget: roundCurrency(updated.monthly_budget),
      color: updated.color,
      icon: updated.icon,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/categories/:id
router.delete('/:id', (req, res, next) => {
  try {
    const db = getDb();
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'ID de categoria inválido.' });
    }

    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Categoria não encontrada.' });
    }

    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
