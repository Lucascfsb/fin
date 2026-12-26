# Missão para o Antigravity — Finanças Desktop (Electron + Express + SQLite + React)

Você é um engenheiro full-stack sênior. Implemente este projeto do zero de forma modular, limpa, 100% offline e sem dependências de nuvem, autenticação ou telemetria.

## 1. Stack e Estrutura de Pastas

- **Desktop Wrapper:** Electron (`electron/main.js`, `electron/preload.js`) iniciando automaticamente o Express local em `127.0.0.1:3001`.
- **Backend:** Node.js (CommonJS) + Express + `cors` + `better-sqlite3`, persistindo em `financas.db` (em produção, usar `app.getPath('userData')/financas.db`).
- **Frontend:** React + Vite + Tailwind CSS + `lucide-react` + `recharts`.

Estrutura alvo:

```text
financas-desktop/
├── electron/
│   ├── main.js
│   └── preload.js
├── server/
│   ├── db.js
│   ├── index.js
│   └── routes/
│       ├── dashboard.js
│       ├── accounts.js
│       ├── categories.js
│       ├── transactions.js
│       └── backup.js
├── src/
│   ├── components/
│   │   ├── Sidebar.jsx
│   │   ├── SummaryCard.jsx
│   │   └── TransactionModal.jsx
│   ├── pages/
│   │   ├── Dashboard.jsx
│   │   ├── Transactions.jsx
│   │   ├── Accounts.jsx
│   │   ├── Categories.jsx
│   │   ├── Import.jsx
│   │   └── Settings.jsx
│   ├── services/api.js
│   ├── App.jsx
│   └── main.jsx
├── .antigravity/STYLE_GUIDE.md
├── package.json
└── vite.config.js
```

## 2. Style Guide & Regras Visuais (`.antigravity/STYLE_GUIDE.md`)

- **Tema:** Dark mode minimalista (`bg-zinc-950` no fundo, `bg-zinc-900` em cards/modais, borda `border-zinc-800`, `rounded-xl`).
- **Tipografia & Moeda:** `tabular-nums` em valores; formatação `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- **Semântica de Cores:** Receitas/positivo `emerald-400/500`, despesas/crítico `rose-400/500`, pendente/atenção `amber-400/500`, saldo/neutro `sky-400` / `indigo-400`.
- **Orçamento por Categoria (barras de progresso):** `< 75%` verde (`bg-emerald-500`), `75%–99%` amarelo (`bg-amber-500`), `>= 100%` vermelho (`bg-rose-500`).
- **SQLite:** Sempre queries parametrizadas, `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, datas ISO `YYYY-MM-DD`, meses `YYYY-MM`.

## 3. Modelagem SQLite e Seed (`server/db.js`)

Criar automaticamente na inicialização se não existirem:

- `accounts (id, name, type ['checking', 'wallet', 'savings', 'credit_card'], initial_balance, credit_limit, closing_day, due_day, color)`
- `categories (id, name, parent_id, type ['income', 'expense'], monthly_budget, color, icon)`
- `transactions (id, description, amount, date, type ['income', 'expense', 'transfer'], status ['paid', 'pending'], account_id, destination_account_id, category_id, invoice_month, installment_number, total_installments, installment_group_id)`
- `import_rules (id, keyword, category_id)`

Seed inicial (apenas se tabelas estiverem vazias):

- Categorias: `Salário` (income), `Rendimentos` (income), `Alimentação` (expense, teto 1200), `Moradia` (expense, teto 2000), `Transporte` (expense, teto 600), `Saúde` (expense, teto 500), `Lazer` (expense, teto 400).
- Regras em `import_rules`: `UBER` -> Transporte, `99APP` -> Transporte, `IFOOD` -> Alimentação, `SUPERMERCADO` -> Alimentação, `FARMACIA` -> Saúde.
- Contas padrão: `Conta Principal` (`checking`, 0) e `Carteira` (`wallet`, 0).

## 4. Regras de Negócio Obrigatórias

- **Saldo de contas:** Calcular dinamicamente a partir de `initial_balance` + transações `paid` (excluindo cartões do saldo líquido em conta).
- **Cartão de crédito:** Calcular `invoice_month` (`YYYY-MM`) a partir de `date` e `closing_day`. Incluir endpoint/ação **"Pagar Fatura"** gerando transferência/débito na conta selecionada.
- **Parcelamento:** Ao informar `total_installments > 1`, gerar N lançamentos sequenciais nos meses/faturas seguintes com mesmo `installment_group_id` e sufixo `(k/N)`.
- **Recorrência mensal:** Gerar lançamentos futuros com `status = 'pending'`.
- **Importação OFX/CSV:** Parser para extratos/faturas BR com pré-visualização editável antes de salvar e auto-categorização via `import_rules` (case-insensitive).
- **Backup:** Endpoints e UI para baixar cópia de `financas.db` e exportar CSV.

## 5. Ordem de Execução (Implemente e Valide Etapa por Etapa)

1. **Base & Electron:** `package.json` (scripts `dev`, `electron:dev`, `build`), `.antigravity/STYLE_GUIDE.md`, `electron/main.js`, `electron/preload.js`, `server/db.js`, `server/index.js`.
2. **Core API + Dashboard:** `routes/dashboard.js` (KPIs: Saldo Total, Receitas do Mês, Despesas do Mês, Previsão de Saldo; Rosca por categoria; Barras Receitas vs. Despesas 6 meses; Contas a vencer em 7 dias) + `src/pages/Dashboard.jsx` + `Sidebar.jsx`.
3. **Contas, Cartões e Categorias:** `routes/accounts.js`, `routes/categories.js`, páginas `Accounts.jsx` (com faturas e "Pagar Fatura") e `Categories.jsx` (subcategorias e barras de orçamento).
4. **Lançamentos Avançados:** `routes/transactions.js` (filtros, busca, parcelamento, recorrência) + `TransactionModal.jsx` + `Transactions.jsx`.
5. **Importação, Regras e Backup:** `routes/backup.js`, `Import.jsx` (OFX/CSV + CRUD de `import_rules`) e `Settings.jsx` (exportar `.db` e `.csv`).

Ao final de cada etapa, liste os arquivos criados/alterados e como testar rapidamente.
