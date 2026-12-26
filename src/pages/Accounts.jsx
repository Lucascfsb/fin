import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Receipt,
  CalendarDays,
} from 'lucide-react';
import { api } from '../services/api';
import {
  formatCurrency,
  formatDatePtBr,
  formatMonthTitle,
  getBudgetBarColor,
  shiftMonth,
} from '../utils/format';

const ACCOUNT_TYPES = [
  { value: 'checking', label: 'Conta corrente', icon: Landmark },
  { value: 'wallet', label: 'Carteira', icon: Wallet },
  { value: 'savings', label: 'Poupança', icon: PiggyBank },
  { value: 'credit_card', label: 'Cartão de crédito', icon: CreditCard },
];

const COLOR_PRESETS = [
  '#38bdf8',
  '#10b981',
  '#6366f1',
  '#f43f5e',
  '#fbbf24',
  '#a855f7',
  '#ec4899',
  '#14b8a6',
];

function getAccountTypeInfo(type) {
  return ACCOUNT_TYPES.find((t) => t.value === type) || ACCOUNT_TYPES[0];
}

function getTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function AccountModal({ open, initialAccount, onClose, onSave }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('checking');
  const [initialBalance, setInitialBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('0');
  const [closingDay, setClosingDay] = useState('25');
  const [dueDay, setDueDay] = useState('5');
  const [color, setColor] = useState('#38bdf8');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialAccount) {
      setName(initialAccount.name || '');
      setType(initialAccount.type || 'checking');
      setInitialBalance(String(initialAccount.initialBalance ?? 0));
      setCreditLimit(String(initialAccount.creditLimit ?? 0));
      setClosingDay(initialAccount.closingDay ? String(initialAccount.closingDay) : '25');
      setDueDay(initialAccount.dueDay ? String(initialAccount.dueDay) : '5');
      setColor(initialAccount.color || '#38bdf8');
    } else {
      setName('');
      setType('checking');
      setInitialBalance('0');
      setCreditLimit('0');
      setClosingDay('25');
      setDueDay('5');
      setColor('#38bdf8');
    }
  }, [open, initialAccount]);

  if (!open) return null;

  const isCard = type === 'credit_card';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome da conta ou cartão.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        type,
        initialBalance: isCard ? 0 : Number(String(initialBalance).replace(',', '.')) || 0,
        creditLimit: isCard ? Number(String(creditLimit).replace(',', '.')) || 0 : 0,
        closingDay: isCard ? Number(closingDay) : null,
        dueDay: isCard ? Number(dueDay) : null,
        color,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erro ao salvar conta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl bg-zinc-900 border border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <h3 className="text-base font-semibold text-zinc-100">
            {initialAccount ? 'Editar conta' : 'Nova conta ou cartão'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Nome</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isCard ? 'Ex: Cartão Nubank' : 'Ex: Conta Nubank'}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
            >
              {ACCOUNT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {!isCard ? (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Saldo inicial (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Limite do cartão (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Dia de fechamento
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                    className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Dia de vencimento
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-2">Cor</label>
            <div className="flex items-center gap-2 flex-wrap">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    color === preset ? 'ring-2 ring-zinc-100 ring-offset-2 ring-offset-zinc-900 scale-110' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: preset }}
                  aria-label={`Selecionar cor ${preset}`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors disabled:opacity-50"
            >
              {saving ? 'Salvando...' : initialAccount ? 'Salvar alterações' : 'Criar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PayInvoiceModal({ open, card, month, liquidAccounts, onClose, onConfirm }) {
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIso);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !card) return;
    setError('');
    setSourceAccountId(liquidAccounts[0]?.id ? String(liquidAccounts[0].id) : '');
    setAmount(card.invoiceRemaining > 0 ? String(card.invoiceRemaining) : '');
    setDate(getTodayIso());
  }, [open, card, liquidAccounts]);

  if (!open || !card) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(String(amount).replace(',', '.'));
    if (!sourceAccountId) {
      setError('Selecione a conta de origem.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onConfirm(card.id, {
        invoiceMonth: month,
        sourceAccountId: Number(sourceAccountId),
        amount: numericAmount,
        date,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erro ao registrar pagamento da fatura.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl bg-zinc-900 border border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">Pagar Fatura</h3>
            <p className="text-xs text-zinc-400">
              {card.name} • {formatMonthTitle(month)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3 flex items-center justify-between text-sm">
            <span className="text-zinc-400">Valor em aberto</span>
            <span className="font-semibold text-rose-400 tabular-nums">
              {formatCurrency(card.invoiceRemaining)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              Conta de origem (débito)
            </label>
            <select
              value={sourceAccountId}
              onChange={(e) => setSourceAccountId(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
            >
              {liquidAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({formatCurrency(acc.currentBalance)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Valor (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Data</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || liquidAccounts.length === 0}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
            >
              {saving ? 'Registrando...' : 'Confirmar pagamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InvoiceDetailModal({ open, card, month, onClose }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !card) return;
    setLoading(true);
    api
      .getCardInvoices(card.id, month)
      .then((res) => setDetails(res))
      .catch(() => setDetails(null))
      .finally(() => setLoading(false));
  }, [open, card, month]);

  if (!open || !card) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl bg-zinc-900 border border-zinc-800 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">
              Fatura — {card.name}
            </h3>
            <p className="text-xs text-zinc-400">{formatMonthTitle(month)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-10 text-center text-sm text-zinc-400">Carregando fatura...</div>
          ) : !details ? (
            <div className="py-10 text-center text-sm text-rose-400">
              Não foi possível carregar os detalhes da fatura.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3">
                  <p className="text-[11px] text-zinc-500">Total fatura</p>
                  <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                    {formatCurrency(details.account.invoiceCharges)}
                  </p>
                </div>
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3">
                  <p className="text-[11px] text-zinc-500">Pago</p>
                  <p className="text-sm font-semibold text-emerald-400 tabular-nums mt-0.5">
                    {formatCurrency(details.account.invoicePayments)}
                  </p>
                </div>
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3">
                  <p className="text-[11px] text-zinc-500">Em aberto</p>
                  <p className="text-sm font-semibold text-rose-400 tabular-nums mt-0.5">
                    {formatCurrency(details.account.invoiceRemaining)}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-2">
                  Lançamentos ({details.items.length})
                </h4>
                {details.items.length === 0 ? (
                  <p className="text-sm text-zinc-500 py-4 text-center border border-dashed border-zinc-800 rounded-lg">
                    Nenhuma compra registrada nesta fatura.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-lg overflow-hidden">
                    {details.items.map((item) => (
                      <div key={item.id} className="px-3.5 py-2.5 flex items-center justify-between bg-zinc-950/40">
                        <div className="min-w-0">
                          <p className="text-sm text-zinc-200 truncate">{item.description}</p>
                          <p className="text-[11px] text-zinc-500">
                            {formatDatePtBr(item.date)} • {item.category_name}
                          </p>
                        </div>
                        <span className="text-sm font-medium text-rose-400 tabular-nums shrink-0 ml-3">
                          {formatCurrency(item.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {details.payments.length > 0 && (
                <div>
                  <h4 className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-2">
                    Pagamentos registrados ({details.payments.length})
                  </h4>
                  <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-lg overflow-hidden">
                    {details.payments.map((p) => (
                      <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between bg-emerald-500/5">
                        <div className="min-w-0">
                          <p className="text-sm text-emerald-300 truncate">{p.description}</p>
                          <p className="text-[11px] text-zinc-500">
                            {formatDatePtBr(p.date)} • De: {p.source_account_name}
                          </p>
                        </div>
                        <span className="text-sm font-medium text-emerald-400 tabular-nums shrink-0 ml-3">
                          {formatCurrency(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Accounts({ month, onMonthChange, onDataChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);
  const [payCard, setPayCard] = useState(null);
  const [detailCard, setDetailCard] = useState(null);

  const loadAccounts = useCallback(async (targetMonth) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.getAccounts(targetMonth);
      setData(response);
    } catch (err) {
      setError(err.message || 'Erro ao carregar contas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts(month);
  }, [month, loadAccounts]);

  const showSuccess = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3500);
  };

  const accounts = data?.accounts || [];
  const summary = data?.summary || {
    liquidBalance: 0,
    totalInvoiceRemaining: 0,
    totalCreditLimit: 0,
    totalCreditUsed: 0,
    totalCreditAvailable: 0,
  };

  const liquidAccounts = useMemo(
    () => accounts.filter((a) => a.type !== 'credit_card'),
    [accounts]
  );
  const creditCards = useMemo(
    () => accounts.filter((a) => a.type === 'credit_card'),
    [accounts]
  );

  const handleSaveAccount = async (payload) => {
    if (editingAccount) {
      await api.updateAccount(editingAccount.id, payload);
      showSuccess('Conta atualizada com sucesso.');
    } else {
      await api.createAccount(payload);
      showSuccess('Conta criada com sucesso.');
    }
    await loadAccounts(month);
    onDataChanged?.();
  };

  const handleDeleteAccount = async (account) => {
    const ok = window.confirm(
      `Excluir "${account.name}"? Todos os lançamentos vinculados a esta conta também serão removidos.`
    );
    if (!ok) return;
    try {
      await api.deleteAccount(account.id);
      showSuccess(`"${account.name}" removida.`);
      await loadAccounts(month);
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Erro ao excluir conta.');
    }
  };

  const handlePayInvoice = async (cardId, payload) => {
    await api.payCardInvoice(cardId, payload);
    showSuccess('Pagamento de fatura registrado!');
    await loadAccounts(month);
    onDataChanged?.();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Contas e Cartões
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Saldos calculados dinamicamente e controle de faturas.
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
              setEditingAccount(null);
              setAccountModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Nova conta</span>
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

      {/* Summary Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-5">
          <p className="text-xs font-medium text-zinc-400">Saldo líquido em contas</p>
          <p className="mt-2 text-2xl font-semibold text-sky-400 tabular-nums">
            {formatCurrency(summary.liquidBalance)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {liquidAccounts.length} {liquidAccounts.length === 1 ? 'conta' : 'contas'}
          </p>
        </div>

        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-5">
          <p className="text-xs font-medium text-zinc-400">
            Faturas em aberto ({formatMonthTitle(month)})
          </p>
          <p className="mt-2 text-2xl font-semibold text-rose-400 tabular-nums">
            {formatCurrency(summary.totalInvoiceRemaining)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {creditCards.length} {creditCards.length === 1 ? 'cartão' : 'cartões'}
          </p>
        </div>

        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-5">
          <p className="text-xs font-medium text-zinc-400">Limite disponível total</p>
          <p className="mt-2 text-2xl font-semibold text-emerald-400 tabular-nums">
            {formatCurrency(summary.totalCreditAvailable)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 tabular-nums">
            De {formatCurrency(summary.totalCreditLimit)}
          </p>
        </div>
      </section>

      {/* Contas Líquidas */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-zinc-300">Contas e Carteiras</h3>
        {loading && !data ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 rounded-xl bg-zinc-900 border border-zinc-800 animate-pulse" />
            ))}
          </div>
        ) : liquidAccounts.length === 0 ? (
          <div className="rounded-xl bg-zinc-900 border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
            Nenhuma conta cadastrada. Clique em &ldquo;Nova conta&rdquo; para começar.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {liquidAccounts.map((acc) => {
              const info = getAccountTypeInfo(acc.type);
              const Icon = info.icon;

              return (
                <div
                  key={acc.id}
                  className="rounded-xl bg-zinc-900 border border-zinc-800 p-5 flex flex-col justify-between hover:border-zinc-700 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${acc.color}20`,
                          border: `1px solid ${acc.color}40`,
                          color: acc.color,
                        }}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-zinc-100 truncate">
                          {acc.name}
                        </h4>
                        <p className="text-xs text-zinc-500">{info.label}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccount(acc);
                          setAccountModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                        title="Editar"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAccount(acc)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-end justify-between">
                    <div>
                      <p className="text-[11px] text-zinc-500">Saldo atual</p>
                      <p
                        className={`text-xl font-semibold tabular-nums mt-0.5 ${
                          acc.currentBalance >= 0 ? 'text-zinc-100' : 'text-rose-400'
                        }`}
                      >
                        {formatCurrency(acc.currentBalance)}
                      </p>
                    </div>
                    <span className="text-[11px] text-zinc-500 tabular-nums">
                      Inicial: {formatCurrency(acc.initialBalance)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Cartões de Crédito */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-300">Cartões de Crédito</h3>
          <button
            type="button"
            onClick={() => {
              setEditingAccount(null);
              setAccountModalOpen(true);
            }}
            className="text-xs text-sky-400 hover:text-sky-300 font-medium"
          >
            + Adicionar cartão
          </button>
        </div>

        {creditCards.length === 0 ? (
          <div className="rounded-xl bg-zinc-900 border border-dashed border-zinc-800 p-8 text-center">
            <CreditCard className="h-8 w-8 text-zinc-600 mx-auto mb-2" />
            <p className="text-sm text-zinc-400">Nenhum cartão de crédito cadastrado.</p>
            <p className="text-xs text-zinc-500 mt-1">
              Cadastre um cartão com dia de fechamento e vencimento para controlar faturas e pagamentos.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {creditCards.map((card) => {
              const usagePercent =
                card.creditLimit > 0 ? Math.min((card.creditUsed / card.creditLimit) * 100, 100) : 0;

              const statusBadge =
                card.invoiceStatus === 'paid'
                  ? { label: 'Fatura paga', cls: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' }
                  : card.invoiceStatus === 'partial'
                  ? { label: 'Pago parcial', cls: 'bg-amber-500/10 border-amber-500/20 text-amber-400' }
                  : card.invoiceStatus === 'open'
                  ? { label: 'Fatura aberta', cls: 'bg-rose-500/10 border-rose-500/20 text-rose-400' }
                  : { label: 'Sem gastos', cls: 'bg-zinc-800 border-zinc-700 text-zinc-400' };

              return (
                <div
                  key={card.id}
                  className="rounded-xl bg-zinc-900 border border-zinc-800 p-5 flex flex-col gap-4 hover:border-zinc-700 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${card.color}20`,
                          border: `1px solid ${card.color}40`,
                          color: card.color,
                        }}
                      >
                        <CreditCard className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-zinc-100 truncate">
                            {card.name}
                          </h4>
                          <span
                            className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${statusBadge.cls}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 flex items-center gap-1.5 mt-0.5 tabular-nums">
                          <CalendarDays className="h-3.5 w-3.5" />
                          Fecha dia {card.closingDay || '—'} • Vence dia {card.dueDay || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccount(card);
                          setAccountModalOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                        title="Editar"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAccount(card)}
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        title="Excluir"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Invoice figures */}
                  <div className="grid grid-cols-3 gap-3 rounded-lg bg-zinc-950/60 border border-zinc-800 p-3">
                    <div>
                      <p className="text-[11px] text-zinc-500">Fatura {formatMonthTitle(month).split(' ')[0]}</p>
                      <p className="text-sm font-semibold text-zinc-100 tabular-nums mt-0.5">
                        {formatCurrency(card.invoiceCharges)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Pago</p>
                      <p className="text-sm font-semibold text-emerald-400 tabular-nums mt-0.5">
                        {formatCurrency(card.invoicePayments)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Em aberto</p>
                      <p className="text-sm font-semibold text-rose-400 tabular-nums mt-0.5">
                        {formatCurrency(card.invoiceRemaining)}
                      </p>
                    </div>
                  </div>

                  {/* Limit bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-400">
                        Limite usado:{' '}
                        <span className="text-zinc-200 tabular-nums font-medium">
                          {formatCurrency(card.creditUsed)}
                        </span>
                      </span>
                      <span className="text-zinc-400 tabular-nums">
                        Disp.: <span className="text-emerald-400 font-medium">{formatCurrency(card.creditAvailable)}</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${getBudgetBarColor(usagePercent)}`}
                        style={{ width: `${usagePercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDetailCard(card)}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/50 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      Ver fatura
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayCard(card)}
                      disabled={card.invoiceRemaining <= 0.009 || liquidAccounts.length === 0}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Pagar Fatura
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <AccountModal
        open={accountModalOpen}
        initialAccount={editingAccount}
        onClose={() => setAccountModalOpen(false)}
        onSave={handleSaveAccount}
      />

      <PayInvoiceModal
        open={Boolean(payCard)}
        card={payCard}
        month={month}
        liquidAccounts={liquidAccounts}
        onClose={() => setPayCard(null)}
        onConfirm={handlePayInvoice}
      />

      <InvoiceDetailModal
        open={Boolean(detailCard)}
        card={detailCard}
        month={month}
        onClose={() => setDetailCard(null)}
      />
    </div>
  );
}
