# Finanças Desktop

Aplicativo desktop de finanças pessoais **100% offline** — sem nuvem, sem login e sem telemetria. Seus dados ficam gravados exclusivamente no seu computador em um banco **SQLite** local.

## Funcionalidades

- **Dashboard Financeiro:** KPIs (Saldo Total, Receitas do Mês, Despesas do Mês e Previsão de Saldo), gráfico de rosca por categoria, comparativo de barras (Receitas vs. Despesas — últimos 6 meses), contas a vencer nos próximos 7 dias e resumo das contas.
- **Contas e Cartões de Crédito:** Cadastro de contas correntes, carteiras, poupança e cartões com cálculo dinâmico de saldo, controle de limite, fechamento/vencimento de fatura e ação **Pagar Fatura** (registra a transferência da conta líquida para o cartão).
- **Categorias e Orçamentos:** Hierarquia com subcategorias (`parent_id`), tetos mensais de gasto e barras de progresso com semântica visual (`< 75%` verde, `75%–99%` amarelo, `>= 100%` vermelho).
- **Lançamentos Avançados:** Receitas, despesas e transferências com filtros combinados, busca, alternância rápida pago/pendente, cálculo automático de `invoice_month` no cartão, **parcelamento** (`k/N` com mesmo `installment_group_id`) e **recorrência mensal** futura (`pending`).
- **Importação OFX/CSV e Regras:** Parser compatível com extratos/faturas brasileiros (`DD/MM/YYYY`, `;` ou `,`, valores BR/US), pré-visualização editável antes de salvar e auto-categorização case-insensitive via `import_rules`.
- **Backup e Exportação:** Download de cópia íntegra de `financas.db` (`db.backup`) e exportação completa em CSV (UTF-8 com BOM para Excel BR).

## Stack

- **Desktop:** Electron (`electron/main.js`, `electron/preload.js`)
- **Backend local:** Node.js (CommonJS) + Express + `cors` + `better-sqlite3` (`127.0.0.1:3001`)
- **Frontend:** React 18 + Vite + Tailwind CSS + `lucide-react` + `recharts`
- **Empacotamento:** `electron-builder` (NSIS/Portable para Windows e AppImage/DEB para Linux)

## Estrutura de Pastas

```text
fin/
├── electron/
│   ├── main.js              # Processo principal (inicia Express, DevTools off em prod)
│   └── preload.js           # Ponte segura (contextIsolation: true)
├── server/
│   ├── db.js                # Schema SQLite (WAL + foreign_keys) e seed inicial
│   ├── index.js             # API Express local em 127.0.0.1:3001
│   └── routes/
│       ├── dashboard.js
│       ├── accounts.js
│       ├── categories.js
│       ├── transactions.js
│       └── backup.js
├── src/
│   ├── components/          # Sidebar, SummaryCard, TransactionModal
│   ├── pages/               # Dashboard, Transactions, Accounts, Categories, Import, Settings
│   ├── services/api.js
│   ├── utils/format.js
│   ├── App.jsx
│   └── main.jsx
├── .antigravity/STYLE_GUIDE.md
├── package.json
└── vite.config.js
```

## Como Rodar em Desenvolvimento

### 1. Instalar dependências

```bash
npm install
```

> **Windows PowerShell:** se `npm.ps1` estiver bloqueado pela política de execução, use `npm.cmd` (ex.: `npm.cmd install`).

### 2. Executar em modo Desktop (Electron + Vite + Express)

```bash
npm run electron:dev
```

### 3. Ou executar no navegador (dois terminais)

```bash
# Terminal 1 — API Express + SQLite
npm run server

# Terminal 2 — Frontend Vite (proxy /api -> 127.0.0.1:3001)
npm run dev
```

Depois acesse `http://127.0.0.1:5173`.

## Como Gerar o Executável Offline (Produção)

Os artefatos são gerados na pasta **`release/`** (já ignorada no `.gitignore`):

```bash
# Windows (gera instalador NSIS .exe e versão portátil .exe)
npm run dist:win

# Linux (gera AppImage e pacote .deb)
npm run dist:linux
```

Onde ficam os arquivos gerados:
- **Windows:** `release/Finanças Desktop-0.1.0-x64.exe` (instalador) e executável portátil em `release/`.
- **Linux:** `release/Finanças Desktop-0.1.0-x64.AppImage` e `release/Finanças Desktop-0.1.0-x64.deb`.

## Onde Fica o Banco de Dados (`financas.db`)

- **Desenvolvimento:** `./financas.db` na raiz do projeto.
- **Produção (`app.isPackaged === true`):** `app.getPath('userData')/financas.db`:
  - **Windows:** `%APPDATA%\Finanças Desktop\financas.db`
  - **Linux:** `~/.config/Finanças Desktop/financas.db`
  - **macOS:** `~/Library/Application Support/Finanças Desktop/financas.db`

Na primeira execução, as tabelas, índices e o seed inicial (contas `Conta Principal` e `Carteira`, 7 categorias e 5 regras de importação) são criados automaticamente.

## Diagnóstico: Se o `better-sqlite3` Falhar no Build ou Execução

O `better-sqlite3` é um módulo nativo C++ (`.node`). O projeto já está configurado com `asarUnpack` e `npmRebuild: true` no `package.json`, mas se ocorrer erro de ABI (`NODE_MODULE_VERSION`) ou compilação:

1. **Verifique se o módulo foi desempacotado no ASAR:**
   Confira se existe a pasta `release/win-unpacked/resources/app.asar.unpacked/node_modules/better-sqlite3`.
2. **Ferramentas de compilação (Windows):**
   Se o `electron-builder` tentar recompilar para o ABI do Electron e falhar por falta de compilador, instale o **Visual Studio Build Tools** com o workload *"Desktop development with C++"* e **Python 3**.
3. **Recompilar manualmente para a versão do Electron:**
   ```bash
   npx @electron/rebuild -f -w better-sqlite3
   ```
4. **Compatibilidade de versão Node/Electron:**
   Em máquinas sem Visual Studio C++, prefira versões de `better-sqlite3` com binário pré-compilado (prebuild) compatível com a versão de Node/Electron em uso.

## Segurança e Privacidade

- `DevTools` desabilitados automaticamente em produção (`devTools: !app.isPackaged`).
- `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true` no `BrowserWindow`.
- Menu nativo removido em produção (`mainWindow.setMenu(null)`).
- Servidor Express escuta exclusivamente em `127.0.0.1:3001`.
- Todas as queries SQLite são parametrizadas (`?`) com `PRAGMA foreign_keys = ON` e `PRAGMA journal_mode = WAL`.
- O `.gitignore` bloqueia `financas.db*`, backups e CSVs exportados para evitar envio acidental de dados pessoais ao GitHub.

## Licença

Projeto privado para uso pessoal.
