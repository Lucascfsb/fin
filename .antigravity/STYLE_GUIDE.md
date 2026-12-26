# Style Guide — Finanças Desktop

Guia visual e técnico obrigatório para todas as telas, componentes e rotas do projeto **Finanças Desktop** (Electron + Express + SQLite + React).

## 1. Tema e Superfícies

- **Modo:** Dark mode minimalista (sem tema claro obrigatório).
- **Fundo global da aplicação:** `bg-zinc-950` (`#09090b`)
- **Cards, painéis, sidebar e modais:** `bg-zinc-900` (`#18181b`)
- **Superfícies elevadas / hover / inputs:** `bg-zinc-800` / `bg-zinc-900/80`
- **Bordas:** `border border-zinc-800` (hover sutil: `border-zinc-700`)
- **Raio de borda padrão:** `rounded-xl` em cards, painéis e modais; `rounded-lg` em botões e inputs.
- **Texto principal:** `text-zinc-100`
- **Texto secundário / rótulos:** `text-zinc-400`
- **Texto terciário / metadados:** `text-zinc-500`

## 2. Tipografia e Formatação de Moeda

- **Fonte:** Sans-serif limpa (`Inter`, fallback do sistema).
- **Valores monetários, percentuais e contadores:** Sempre aplicar a classe `tabular-nums` para alinhamento numérico vertical.
- **Formatação de moeda (BRL):**
  ```js
  export const formatCurrency = (value) =>
    new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(Number(value) || 0);
  ```
- **Formatação de data:** Exibir em `pt-BR` (`DD/MM/YYYY`), armazenar no banco sempre em ISO `YYYY-MM-DD`.
- **Competência / Mês:** Armazenar e trafegar sempre em `YYYY-MM`.

## 3. Semântica de Cores

| Significado | Cor de texto / ícone | Fundo sutil / badge |
| --- | --- | --- |
| Receitas / Positivo | `text-emerald-400` / `emerald-500` | `bg-emerald-500/10 border-emerald-500/20` |
| Despesas / Crítico | `text-rose-400` / `rose-500` | `bg-rose-500/10 border-rose-500/20` |
| Pendente / Atenção | `text-amber-400` / `amber-500` | `bg-amber-500/10 border-amber-500/20` |
| Saldo / Neutro / Destaque | `text-sky-400` / `text-indigo-400` | `bg-sky-500/10 border-sky-500/20` |

## 4. Orçamento por Categoria (Barras de Progresso)

- **`< 75%` do teto mensal:** Verde — `bg-emerald-500`
- **`75%` a `99%` do teto mensal:** Amarelo — `bg-amber-500`
- **`>= 100%` do teto mensal:** Vermelho — `bg-rose-500`

## 5. Convenções de SQLite e Backend

- **Driver:** `better-sqlite3` (CommonJS).
- **Segurança:** Sempre utilizar **queries parametrizadas** (`?`), nunca interpolar valores de entrada em SQL.
- **Integridade e performance:** Executar na inicialização:
  - `PRAGMA foreign_keys = ON;`
  - `PRAGMA journal_mode = WAL;`
- **Datas e meses:** Datas em `YYYY-MM-DD`, meses/faturas em `YYYY-MM`.
- **Host local:** Express vinculado exclusivamente a `127.0.0.1:3001` (100% offline, sem nuvem ou telemetria).
- **Caminho do banco:** `financas.db` na raiz do projeto em desenvolvimento; `app.getPath('userData')/financas.db` em produção (Electron empacotado).

## 6. Arquitetura e Componentes

- **Ícones:** `lucide-react` (espessura padrão, tamanho `18px`–`20px` em navegação e botões).
- **Gráficos:** `recharts` dentro de `ResponsiveContainer`, com tooltips escuros (`bg-zinc-900`, `border-zinc-800`, `rounded-lg`) e valores formatados em BRL.
- **Estados vazios:** Exibir card/mensagem discreta com orientação clara ao usuário.
- **Feedback de carregamento e erro:** Skeletons/indicadores sutis em `zinc-800` e banners de erro com `rose-400/500`.
