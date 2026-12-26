import React from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Target,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CalendarClock,
  AlertCircle,
  PieChart as PieChartIcon,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import SummaryCard from '../components/SummaryCard';
import {
  formatCurrency,
  formatDatePtBr,
  formatMonthTitle,
  getBudgetBarColor,
  getDaysUntil,
} from '../utils/format';

function DonutTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 shadow-xl text-xs">
      <p className="font-medium text-zinc-100 flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
        {item.name}
      </p>
      <p className="mt-1 text-zinc-300 tabular-nums">{formatCurrency(item.total)}</p>
      <p className="text-zinc-500 tabular-nums">{item.percentOfTotal.toFixed(1)}% das despesas</p>
    </div>
  );
}

function BarTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 shadow-xl text-xs space-y-1">
      <p className="font-medium text-zinc-200 mb-1">{label}</p>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="font-medium text-zinc-100 tabular-nums">
            {formatCurrency(entry.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard({
  month,
  onPrevMonth,
  onNextMonth,
  onRefresh,
  data,
  loading,
  error,
}) {
  const kpis = data?.kpis || {
    totalBalance: 0,
    monthIncome: 0,
    monthIncomePaid: 0,
    monthIncomePending: 0,
    monthExpense: 0,
    monthExpensePaid: 0,
    monthExpensePending: 0,
    projectedBalance: 0,
  };

  const expensesByCategory = data?.expensesByCategory || [];
  const monthlyComparison = data?.monthlyComparison || [];
  const upcomingBills = data?.upcomingBills || [];
  const accountsSummary = data?.accountsSummary || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">Dashboard</h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Visão geral das suas contas, fluxo mensal e vencimentos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-zinc-900 border border-zinc-800 p-1">
            <button
              type="button"
              onClick={onPrevMonth}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-sm font-medium text-zinc-200 min-w-[136px] text-center">
              {formatMonthTitle(month)}
            </span>
            <button
              type="button"
              onClick={onNextMonth}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              aria-label="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm text-zinc-300 hover:text-zinc-100 hover:border-zinc-700 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>
        </div>
      </header>

      {/* Error Banner */}
      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 flex items-center gap-3 text-sm text-rose-400">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard
          title="Saldo Total"
          value={kpis.totalBalance}
          subtitle="Contas líquidas (exclui cartões)"
          icon={Wallet}
          tone="sky"
          loading={loading && !data}
        />
        <SummaryCard
          title="Receitas do Mês"
          value={kpis.monthIncome}
          subtitle={`Recebido: ${formatCurrency(kpis.monthIncomePaid)}`}
          icon={TrendingUp}
          tone="emerald"
          loading={loading && !data}
        />
        <SummaryCard
          title="Despesas do Mês"
          value={kpis.monthExpense}
          subtitle={`Pago: ${formatCurrency(kpis.monthExpensePaid)}`}
          icon={TrendingDown}
          tone="rose"
          loading={loading && !data}
        />
        <SummaryCard
          title="Previsão de Saldo"
          value={kpis.projectedBalance}
          subtitle={`Pendente: +${formatCurrency(kpis.monthIncomePending)} / -${formatCurrency(kpis.monthExpensePending)}`}
          icon={Target}
          tone="indigo"
          loading={loading && !data}
        />
      </section>

      {/* Charts Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        {/* Barras: Receitas vs Despesas (6 meses) */}
        <div className="xl:col-span-3 rounded-xl bg-zinc-900 border border-zinc-800 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-zinc-800 border border-zinc-700/60 flex items-center justify-center text-sky-400">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  Receitas vs. Despesas
                </h3>
                <p className="text-xs text-zinc-500">Últimos 6 meses</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Receitas
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                Despesas
              </span>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyComparison} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke="#71717a"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke="#71717a"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `R$ ${v}`}
                  width={72}
                />
                <Tooltip content={<BarTooltip />} cursor={{ fill: 'rgba(63, 63, 70, 0.25)' }} />
                <Bar dataKey="income" name="Receitas" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={32} />
                <Bar dataKey="expense" name="Despesas" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Rosca: Despesas por Categoria */}
        <div className="xl:col-span-2 rounded-xl bg-zinc-900 border border-zinc-800 p-5 flex flex-col">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="h-8 w-8 rounded-lg bg-zinc-800 border border-zinc-700/60 flex items-center justify-center text-rose-400">
              <PieChartIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Despesas por Categoria
              </h3>
              <p className="text-xs text-zinc-500">{formatMonthTitle(month)}</p>
            </div>
          </div>

          {expensesByCategory.length === 0 ? (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center px-4">
              <div className="h-12 w-12 rounded-full bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center text-zinc-500 mb-3">
                <PieChartIcon className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-zinc-300">Sem despesas neste mês</p>
              <p className="text-xs text-zinc-500 mt-1">
                Quando você registrar gastos, a distribuição e o uso do orçamento aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expensesByCategory}
                      dataKey="total"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {expensesByCategory.map((entry) => (
                        <Cell key={entry.categoryId} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<DonutTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 space-y-2.5 max-h-44 overflow-y-auto pr-1">
                {expensesByCategory.map((cat) => (
                  <div key={cat.categoryId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-zinc-300 truncate">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="text-zinc-200 font-medium tabular-nums shrink-0 ml-2">
                        {formatCurrency(cat.total)}
                      </span>
                    </div>
                    {cat.monthlyBudget > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-zinc-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${getBudgetBarColor(
                              cat.percentOfBudget || 0
                            )}`}
                            style={{ width: `${Math.min(cat.percentOfBudget || 0, 100)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-zinc-500 tabular-nums w-9 text-right">
                          {Math.round(cat.percentOfBudget || 0)}%
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Grid: Contas a vencer + Contas cadastradas */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Contas a vencer em 7 dias */}
        <div className="xl:col-span-2 rounded-xl bg-zinc-900 border border-zinc-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  Contas a Vencer (Próximos 7 dias)
                </h3>
                <p className="text-xs text-zinc-500">Despesas com status pendente</p>
              </div>
            </div>
            <span className="text-xs font-medium px-2 py-1 rounded-md bg-zinc-800 text-zinc-400 tabular-nums">
              {upcomingBills.length} {upcomingBills.length === 1 ? 'item' : 'itens'}
            </span>
          </div>

          {upcomingBills.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-800 py-8 text-center">
              <p className="text-sm text-zinc-400">Nenhuma conta pendente nos próximos 7 dias.</p>
              <p className="text-xs text-zinc-500 mt-1">Tudo em dia por aqui.</p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-800">
              {upcomingBills.map((bill) => {
                const daysLeft = getDaysUntil(bill.date, data?.today);
                const badgeText =
                  daysLeft === 0
                    ? 'Vence hoje'
                    : daysLeft === 1
                    ? 'Vence amanhã'
                    : `Em ${daysLeft} dias`;

                return (
                  <div
                    key={bill.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-100 truncate">
                        {bill.description}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-2">
                        <span>{bill.categoryName}</span>
                        <span>•</span>
                        <span>{bill.accountName}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold text-rose-400 tabular-nums">
                        {formatCurrency(bill.amount)}
                      </p>
                      <p className="text-[11px] text-amber-400 tabular-nums">
                        {formatDatePtBr(bill.date)} • {badgeText}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Resumo das Contas */}
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-5">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="h-8 w-8 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Minhas Contas</h3>
              <p className="text-xs text-zinc-500">Saldos atuais calculados</p>
            </div>
          </div>

          <div className="space-y-3">
            {accountsSummary.map((acc) => (
              <div
                key={acc.id}
                className="rounded-lg bg-zinc-950/60 border border-zinc-800 px-3.5 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: acc.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-200 truncate">{acc.name}</p>
                    <p className="text-[11px] text-zinc-500 capitalize">
                      {acc.type === 'checking'
                        ? 'Conta corrente'
                        : acc.type === 'wallet'
                        ? 'Carteira'
                        : acc.type === 'savings'
                        ? 'Poupança'
                        : 'Cartão de crédito'}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-sm font-semibold tabular-nums shrink-0 ${
                    acc.currentBalance >= 0 ? 'text-zinc-100' : 'text-rose-400'
                  }`}
                >
                  {formatCurrency(acc.currentBalance)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
