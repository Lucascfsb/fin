const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

let dbInstance = null;

function normalizeParams(rawArgs) {
  let params = rawArgs;
  if (rawArgs.length === 1 && Array.isArray(rawArgs[0])) {
    params = rawArgs[0];
  }
  return params.map((value) => (value === undefined ? null : value));
}

function createCompatWrapper(rawDb, dbPath) {
  let txDepth = 0;

  function persist() {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
    const data = rawDb.export();
    const buffer = Buffer.from(data);
    const tmpPath = `${dbPath}.tmp`;
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, dbPath);
  }

  function queryScalar(sql) {
    const result = rawDb.exec(sql);
    if (!result.length || !result[0].values.length) return 0;
    return result[0].values[0][0];
  }

  const wrapper = {
    name: dbPath,

    pragma(statement) {
      const normalized = String(statement || '').trim();
      if (!normalized) return;
      // sql.js opera em memória com persistência em arquivo; WAL não se aplica
      if (/^journal_mode\s*=/i.test(normalized)) {
        return 'memory';
      }
      rawDb.run(`PRAGMA ${normalized};`);
    },

    exec(sql) {
      rawDb.exec(sql);
      if (txDepth === 0) {
        persist();
      }
      return wrapper;
    },

    prepare(sql) {
      return {
        all(...rawArgs) {
          const params = normalizeParams(rawArgs);
          const stmt = rawDb.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(params);
            }
            const rows = [];
            while (stmt.step()) {
              rows.push(stmt.getAsObject());
            }
            return rows;
          } finally {
            stmt.free();
          }
        },

        get(...rawArgs) {
          const params = normalizeParams(rawArgs);
          const stmt = rawDb.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(params);
            }
            if (!stmt.step()) {
              return undefined;
            }
            return stmt.getAsObject();
          } finally {
            stmt.free();
          }
        },

        run(...rawArgs) {
          const params = normalizeParams(rawArgs);
          const stmt = rawDb.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(params);
            }
            stmt.step();
          } finally {
            stmt.free();
          }

          const lastInsertRowid = Number(queryScalar('SELECT last_insert_rowid()'));
          const changes = Number(rawDb.getRowsModified());

          if (txDepth === 0) {
            persist();
          }

          return {
            lastInsertRowid,
            changes,
          };
        },
      };
    },

    transaction(fn) {
      return function runInTransaction(...args) {
        const isOuter = txDepth === 0;
        const savepoint = `sp_${txDepth}`;

        if (isOuter) {
          rawDb.run('BEGIN TRANSACTION;');
        } else {
          rawDb.run(`SAVEPOINT ${savepoint};`);
        }

        txDepth += 1;
        try {
          const result = fn(...args);
          txDepth -= 1;

          if (isOuter) {
            rawDb.run('COMMIT;');
            persist();
          } else {
            rawDb.run(`RELEASE SAVEPOINT ${savepoint};`);
          }
          return result;
        } catch (err) {
          txDepth -= 1;
          try {
            if (isOuter) {
              rawDb.run('ROLLBACK;');
            } else {
              rawDb.run(`ROLLBACK TO SAVEPOINT ${savepoint};`);
              rawDb.run(`RELEASE SAVEPOINT ${savepoint};`);
            }
          } catch {
            // ignore rollback error
          }
          throw err;
        }
      };
    },

    async backup(destPath) {
      const dir = path.dirname(destPath);
      await fs.promises.mkdir(dir, { recursive: true });
      const data = rawDb.export();
      await fs.promises.writeFile(destPath, Buffer.from(data));
      return destPath;
    },

    flush() {
      persist();
    },

    close() {
      try {
        persist();
      } finally {
        rawDb.close();
      }
    },
  };

  return wrapper;
}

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

async function initDatabase(customPath) {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath =
    customPath ||
    process.env.FINANCAS_DB_PATH ||
    path.join(__dirname, '..', 'financas.db');

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
  const wasmBinary = fs.readFileSync(wasmPath);
  const SQL = await initSqlJs({ wasmBinary });

  const rawDb = fs.existsSync(dbPath)
    ? new SQL.Database(fs.readFileSync(dbPath))
    : new SQL.Database();

  const db = createCompatWrapper(rawDb, dbPath);
  db.pragma('foreign_keys = ON');
  createSchema(db);
  seedDatabase(db);
  db.flush();

  dbInstance = db;
  return dbInstance;
}

function getDb() {
  if (!dbInstance) {
    throw new Error('Banco de dados não inicializado. Chame await initDatabase() antes de usar getDb().');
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
