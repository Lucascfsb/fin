const express = require('express');
const cors = require('cors');
const path = require('path');
const { initDatabase, closeDatabase } = require('./db');
const dashboardRoutes = require('./routes/dashboard');
const accountsRoutes = require('./routes/accounts');
const categoriesRoutes = require('./routes/categories');
const transactionsRoutes = require('./routes/transactions');
const backupRoutes = require('./routes/backup');

let serverInstance = null;

async function createApp(dbPath) {
  await initDatabase(dbPath);

  const app = express();

  app.use(
    cors({
      origin: [
        'http://127.0.0.1:5173',
        'http://localhost:5173',
        'null',
      ],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/accounts', accountsRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/transactions', transactionsRoutes);
  app.use('/api/backup', backupRoutes);

  app.use((req, res) => {
    res.status(404).json({ error: `Rota não encontrada: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(err.status || 500).json({
      error: err.message || 'Erro interno do servidor',
    });
  });

  return app;
}

async function startServer({ port = 3001, host = '127.0.0.1', dbPath } = {}) {
  if (serverInstance) {
    return serverInstance;
  }

  const app = await createApp(dbPath);

  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      serverInstance = server;
      console.log(`[Finanças API] Rodando em http://${host}:${port}`);
      resolve(server);
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.warn(`[Finanças API] Porta ${port} já está em uso. Reutilizando servidor existente.`);
        resolve(null);
      } else {
        reject(err);
      }
    });
  });
}

function stopServer() {
  return new Promise((resolve) => {
    if (!serverInstance) {
      closeDatabase();
      return resolve();
    }

    serverInstance.close(() => {
      serverInstance = null;
      closeDatabase();
      resolve();
    });
  });
}

if (require.main === module) {
  const defaultDbPath = path.join(__dirname, '..', 'financas.db');
  const port = Number(process.env.PORT) || 3001;
  startServer({ port, host: '127.0.0.1', dbPath: defaultDbPath }).catch((err) => {
    console.error('Falha ao iniciar servidor:', err);
    process.exit(1);
  });

  const shutdown = async () => {
    await stopServer();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = {
  createApp,
  startServer,
  stopServer,
};
