const Database = require('better-sqlite3');
const path = require('path');

let dbInstance = null;

function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('checking', 'wallet', 'savings', 'credit_card')),
      initial_balance REAL NOT NULL DEFAULT 0,
      credit_limit REAL DEFAULT 0,
      closing_day INTEGER CHECK (closing_day IS NULL OR (closing_day >= 1 AND closing_day <= 31)),
      due_day INTEGER CHECK (due_day IS NULL OR (due_day >= 1 AND due_day <= 31)),
      color TEXT NOT NULL DEFAULT '#38bdf8'
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      parent_id INTEGER NULL REFERENCES categories(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      monthly_budget REAL NOT NULL DEFAULT 0,
      color TEXT NOT NULL DEFAULT '#6366f1',
      icon TEXT NOT NULL DEFAULT 'tag'
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      date TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
      status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending')),
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      destination_account_id INTEGER NULL REFERENCES accounts(id) ON DELETE SET NULL,
      category_id INTEGER NULL REFERENCES categories(id) ON DELETE SET NULL,
      invoice_month TEXT NULL,
      installment_number INTEGER NULL,
      total_installments INTEGER NULL,
      installment_group_id TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS import_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      keyword TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
    CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
    CREATE INDEX IF NOT EXISTS idx_transactions_invoice_month ON transactions(invoice_month);
    CREATE INDEX IF NOT EXISTS idx_transactions_installment_group ON transactions(installment_group_id);
  `);
}

function seedDatabase(db) {
  const seedTx = db.transaction(() => {
    const accountCount = db.prepare('SELECT COUNT(*) AS count FROM accounts').get().count;
    if (accountCount === 0) {
      const insertAccount = db.prepare(`
        INSERT INTO accounts (name, type, initial_balance, credit_limit, closing_day, due_day, color)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertAccount.run('Conta Principal', 'checking', 0, 0, null, null, '#38bdf8');
      insertAccount.run('Carteira', 'wallet', 0, 0, null, null, '#10b981');
    }

    const categoryCount = db.prepare('SELECT COUNT(*) AS count FROM categories').get().count;
    if (categoryCount === 0) {
      const insertCategory = db.prepare(`
        INSERT INTO categories (name, parent_id, type, monthly_budget, color, icon)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertCategory.run('Salário', null, 'income', 0, '#10b981', 'briefcase');
      insertCategory.run('Rendimentos', null, 'income', 0, '#34d399', 'trending-up');
      insertCategory.run('Alimentação', null, 'expense', 1200, '#f43f5e', 'utensils');
      insertCategory.run('Moradia', null, 'expense', 2000, '#818cf8', 'home');
      insertCategory.run('Transporte', null, 'expense', 600, '#38bdf8', 'car');
      insertCategory.run('Saúde', null, 'expense', 500, '#fbbf24', 'heart-pulse');
      insertCategory.run('Lazer', null, 'expense', 400, '#c084fc', 'gamepad-2');
    }

    const ruleCount = db.prepare('SELECT COUNT(*) AS count FROM import_rules').get().count;
    if (ruleCount === 0) {
      const findCategoryId = db.prepare('SELECT id FROM categories WHERE name = ? LIMIT 1');
      const insertRule = db.prepare(`
        INSERT INTO import_rules (keyword, category_id)
        VALUES (?, ?)
      `);

      const defaultRules = [
        { keyword: 'UBER', category: 'Transporte' },
        { keyword: '99APP', category: 'Transporte' },
        { keyword: 'IFOOD', category: 'Alimentação' },
        { keyword: 'SUPERMERCADO', category: 'Alimentação' },
        { keyword: 'FARMACIA', category: 'Saúde' },
      ];

      for (const rule of defaultRules) {
        const row = findCategoryId.get(rule.category);
        if (row) {
          insertRule.run(rule.keyword, row.id);
        }
      }
    }
  });

  seedTx();
}

function initDatabase(customPath) {
  const dbPath = customPath || process.env.FINANCAS_DB_PATH || path.join(__dirname, '..', 'financas.db');

  if (dbInstance) {
    return dbInstance;
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  createSchema(db);
  seedDatabase(db);

  dbInstance = db;
  return dbInstance;
}

function getDb() {
  if (!dbInstance) {
    return initDatabase();
  }
  return dbInstance;
}

function closeDatabase() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  initDatabase,
  getDb,
  closeDatabase,
};
