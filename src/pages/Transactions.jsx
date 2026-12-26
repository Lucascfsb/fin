import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  ArrowLeftRight,
  AlertCircle,
  Filter,
} from 'lucide-react';
import TransactionModal from '../components/TransactionModal';
import { api } from '../services/api';
import {
  formatCurrency,
  formatDatePtBr,
  formatMonthTitle,
  shiftMonth,
} from '../utils/format';

export default function Transactions({ month, onMonthChange, onDataChanged }) {
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState({ count: 0, income: 0, expense: 0, balance: 0 });
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);

  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterAccount, setFilterAccount] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);

  const loadMetadata = useCallback(async () => {
    try {
      const [accRes, catRes] = await Promise.all([api.getAccounts(month), api.getCategories(month)]);
      setAccounts(accRes.accounts || []);
      setCategories(catRes.categories || []);
    } catch {
      // handled in main loader
    }
  }, [month]);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTransactions({
        month,
        type: filterType,
        status: filterStatus,
        accountId: filterAccount,
        categoryId: filterCategory,
        search,
      });
      setTransactions(res.transactions || []);
      setSummary(res.summary || { count: 0, income: 0, expense: 0, balance: 0 });
    } catch (err) {
      setError(err.message || 'Erro ao carregar lançamentos.');
    } finally {
      setLoading(false);
    }
  }, [month, filterType, filterStatus, filterAccount, filterCategory, search]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const showSuccess = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleSave = async (payload) => {
    if (editingTx) {
      await api.updateTransaction(editingTx.id, payload);
      showSuccess('Lançamento atualizado.');
    } else {
      const res = await api.createTransaction(payload);
      showSuccess(
        res.createdCount > 1
          ? `${res.createdCount} lançamentos criados com sucesso.`
          : 'Lançamento adicionado.'
      );
    }
    await loadTransactions();
    onDataChanged?.();
  };

  const handleToggleStatus = async (tx) => {
    try {
      await api.toggleTransactionStatus(tx.id);
      await loadTransactions();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Erro ao atualizar status.');
    }
  };

  const handleDelete = async (tx) => {
    if (tx.installmentGroupId) {
      const removeAll = window.confirm(
        `Este lançamento faz parte de um grupo (${tx.description}).\n\nOK = excluir TODAS as parcelas/ocorrências do grupo.\nCancelar = excluir apenas este item.`
      );
      const scope = removeAll ? 'group' : 'single';
      if (!removeAll && !window.confirm(`Confirmar exclusão apenas de "${tx.description}"?`)) {
        return;
      }
      await api.deleteTransaction(tx.id, scope);
      showSuccess(
        scope === 'group' ? 'Grupo de lançamentos excluído.' : 'Lançamento excluído.'
      );
    } else {
      if (!window.confirm(`Excluir "${tx.description}"?`)) return;
      await api.deleteTransaction(tx.id, 'single');
      showSuccess('Lançamento excluído.');
    }
    await loadTransactions();
    onDataChanged?.();
  };

  const clearFilters = () => {
    setFilterType('');
    setFilterStatus('');
    setFilterAccount('');
    setFilterCategory('');
    setSearch('');
  };

  const hasFilters = Boolean(
    filterType || filterStatus || filterAccount || filterCategory || search
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">Lançamentos</h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Receitas, despesas, transferências, parcelamentos e recorrências.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-zinc-900 border border-zinc-800 p-1">
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonth(month, -1))}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-sm font-medium text-zinc-200 min-w-[130px] text-center">
              {formatMonthTitle(month)}
            </span>
            <button
              type="button"
              onClick={() => onMonthChange(shiftMonth(month, 1))}
              className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              aria-label="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Novo</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-3 flex items-center gap-2.5 text-sm text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 flex items-center gap-2.5 text-sm text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Summary Bar */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-xs text-zinc-400">Lançamentos</p>
          <p className="text-xl font-semibold text-zinc-100 tabular-nums mt-1">{summary.count}</p>
        </div>
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-xs text-zinc-400">Receitas</p>
          <p className="text-xl font-semibold text-emerald-400 tabular-nums mt-1">
            {formatCurrency(summary.income)}
          </p>
        </div>
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-xs text-zinc-400">Despesas</p>
          <p className="text-xl font-semibold text-rose-400 tabular-nums mt-1">
            {formatCurrency(summary.expense)}
          </p>
        </div>
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-4">
          <p className="text-xs text-zinc-400">Resultado do período</p>
          <p
            className={`text-xl font-semibold tabular-nums mt-1 ${
              summary.balance >= 0 ? 'text-sky-400' : 'text-rose-400'
            }`}
          >
            {formatCurrency(summary.balance)}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section className="rounded-xl bg-zinc-900 border border-zinc-800 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição..."
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-sky-500"
          >
            <option value="">Todos os tipos</option>
            <option value="expense">Despesas</option>
            <option value="income">Receitas</option>
            <option value="transfer">Transferências</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-sky-500"
          >
            <option value="">Todos os status</option>
            <option value="paid">Pago / Recebido</option>
            <option value="pending">Pendente</option>
          </select>

          <select
            value={filterAccount}
            onChange={(e) => setFilterAccount(e.target.value)}
            className="rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-sky-500"
          >
            <option value="">Todas as contas</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="flex-1 min-w-0 rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-sky-500"
            >
              <option value="">Todas categorias</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="p-2 rounded-lg border border-zinc-700 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
                title="Limpar filtros"
              >
                <Filter className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Table */}
      <section className="rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-zinc-400">Carregando lançamentos...</div>
        ) : transactions.length === 0 ? (
          <div className="p-12 text-center">
            <ArrowLeftRight className="h-8 w-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-sm text-zinc-300">Nenhum lançamento encontrado neste período.</p>
            <p className="text-xs text-zinc-500 mt-1">
              Clique em &ldquo;Novo&rdquo; para adicionar sua primeira receita, despesa ou transferência.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/60 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Descrição</th>
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Conta</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Valor</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                {transactions.map((tx) => {
                  const amountColor =
                    tx.type === 'income'
                      ? 'text-emerald-400'
                      : tx.type === 'expense'
                      ? 'text-rose-400'
                      : 'text-sky-400';

                  const prefix = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-zinc-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-zinc-400 whitespace-nowrap tabular-nums">
                        {formatDatePtBr(tx.date)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-zinc-100">{tx.description}</span>
                          {tx.invoiceMonth && tx.accountType === 'credit_card' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 tabular-nums">
                              Fat. {tx.invoiceMonth}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-300 whitespace-nowrap">
                        {tx.type === 'transfer' ? (
                          <span className="text-xs text-sky-400">Transferência</span>
                        ) : tx.categoryName ? (
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: tx.categoryColor || '#71717a' }}
                            />
                            {tx.categoryName}
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-500">Sem categoria</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 whitespace-nowrap">
                        {tx.type === 'transfer' && tx.destinationAccountName
                          ? `${tx.accountName} → ${tx.destinationAccountName}`
                          : tx.accountName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(tx)}
                          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-full border transition-colors ${
                            tx.status === 'paid'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                              : 'bg-amber-500/10 border-amber-500/20 text-amber-400 hover:bg-amber-500/20'
                          }`}
                          title="Clique para alternar status"
                        >
                          {tx.status === 'paid' ? (
                            <>
                              <CheckCircle2 className="h-3 w-3" />
                              Pago
                            </>
                          ) : (
                            <>
                              <Clock className="h-3 w-3" />
                              Pendente
                            </>
                          )}
                        </button>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums ${amountColor}`}
                      >
                        {prefix}
                        {formatCurrency(tx.amount)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                            title="Editar"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(tx)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            title="Excluir"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TransactionModal
        open={modalOpen}
        initialTransaction={editingTx}
        accounts={accounts}
        categories={categories}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
