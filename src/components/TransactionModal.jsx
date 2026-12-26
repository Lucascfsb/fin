import React, { useEffect, useMemo, useState } from 'react';
import { X, Layers, Repeat } from 'lucide-react';
import { formatCurrency } from '../utils/format';

function getTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export default function TransactionModal({
  open,
  initialTransaction,
  accounts = [],
  categories = [],
  onClose,
  onSave,
}) {
  const [type, setType] = useState('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayIso);
  const [status, setStatus] = useState('paid');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [mode, setMode] = useState('single'); // 'single' | 'installment' | 'recurring'
  const [totalInstallments, setTotalInstallments] = useState('2');
  const [recurringMonths, setRecurringMonths] = useState('3');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');

    if (initialTransaction) {
      setType(initialTransaction.type || 'expense');
      setDescription(initialTransaction.description || '');
      setAmount(String(initialTransaction.amount ?? ''));
      setDate(initialTransaction.date || getTodayIso());
      setStatus(initialTransaction.status || 'paid');
      setAccountId(String(initialTransaction.accountId || accounts[0]?.id || ''));
      setDestinationAccountId(
        initialTransaction.destinationAccountId
          ? String(initialTransaction.destinationAccountId)
          : ''
      );
      setCategoryId(initialTransaction.categoryId ? String(initialTransaction.categoryId) : '');
      setMode('single');
    } else {
      setType('expense');
      setDescription('');
      setAmount('');
      setDate(getTodayIso());
      setStatus('paid');
      setAccountId(accounts[0]?.id ? String(accounts[0].id) : '');
      setDestinationAccountId(accounts[1]?.id ? String(accounts[1].id) : '');
      setCategoryId('');
      setMode('single');
      setTotalInstallments('2');
      setRecurringMonths('3');
    }
  }, [open, initialTransaction, accounts]);

  const filteredCategories = useMemo(() => {
    if (type === 'transfer') return [];
    return categories.filter((c) => c.type === type);
  }, [categories, type]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => String(a.id) === String(accountId)),
    [accounts, accountId]
  );

  const installmentPreview = useMemo(() => {
    const val = Number(String(amount).replace(',', '.'));
    const count = Math.max(2, Math.floor(Number(totalInstallments) || 2));
    if (!Number.isFinite(val) || val <= 0) return null;
    return `${count}x de ${formatCurrency(val / count)}`;
  }, [amount, totalInstallments]);

  if (!open) return null;

  const isEditing = Boolean(initialTransaction);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(String(amount).replace(',', '.'));
    if (!description.trim()) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }
    if (!accountId) {
      setError('Selecione uma conta.');
      return;
    }
    if (type === 'transfer' && (!destinationAccountId || destinationAccountId === accountId)) {
      setError('Selecione uma conta de destino diferente da origem.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        description: description.trim(),
        amount: numericAmount,
        date,
        type,
        status,
        accountId: Number(accountId),
        destinationAccountId: type === 'transfer' ? Number(destinationAccountId) : null,
        categoryId: type !== 'transfer' && categoryId ? Number(categoryId) : null,
        totalInstallments:
          !isEditing && type === 'expense' && mode === 'installment'
            ? Number(totalInstallments)
            : 1,
        recurringMonths:
          !isEditing && mode === 'recurring' ? Number(recurringMonths) : 0,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erro ao salvar lançamento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl bg-zinc-900 border border-zinc-800 shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <h3 className="text-base font-semibold text-zinc-100">
            {isEditing ? 'Editar lançamento' : 'Novo lançamento'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          {/* Type Tabs */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-zinc-950 border border-zinc-800">
            {[
              { value: 'expense', label: 'Despesa', active: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
              { value: 'income', label: 'Receita', active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
              { value: 'transfer', label: 'Transferência', active: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setType(opt.value);
                  setCategoryId('');
                  if (opt.value !== 'expense' && mode === 'installment') {
                    setMode('single');
                  }
                }}
                className={`rounded-md py-1.5 text-xs font-medium border transition-colors ${
                  type === opt.value
                    ? opt.active
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Descrição</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Supermercado, Salário, Aluguel..."
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                {mode === 'installment' && !isEditing ? 'Valor total (R$)' : 'Valor (R$)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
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

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
              >
                <option value="paid">Pago / Recebido</option>
                <option value="pending">Pendente</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                {type === 'transfer' ? 'Conta de origem' : 'Conta / Cartão'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                    {acc.type === 'credit_card' ? ' (Cartão)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {type === 'transfer' ? (
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Conta de destino
                </label>
                <select
                  value={destinationAccountId}
                  onChange={(e) => setDestinationAccountId(e.target.value)}
                  className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
                >
                  <option value="">Selecione...</option>
                  {accounts
                    .filter((a) => String(a.id) !== String(accountId))
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">Categoria</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
                >
                  <option value="">Sem categoria</option>
                  {filteredCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.parentId ? `↳ ${cat.name}` : cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {selectedAccount?.type === 'credit_card' && (
            <div className="rounded-lg bg-indigo-500/10 border border-indigo-500/20 px-3 py-2 text-xs text-indigo-300">
              Cartão selecionado: o mês da fatura será calculado automaticamente usando o fechamento (dia {selectedAccount.closingDay || '—'}).
            </div>
          )}

          {/* Installment / Recurrence (only on create) */}
          {!isEditing && (
            <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                    mode === 'single'
                      ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Único
                </button>
                {type === 'expense' && (
                  <button
                    type="button"
                    onClick={() => setMode('installment')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                      mode === 'installment'
                        ? 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Parcelado
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMode('recurring')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                    mode === 'recurring'
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  Recorrência mensal
                </button>
              </div>

              {mode === 'installment' && type === 'expense' && (
                <div className="flex items-center gap-3">
                  <label className="text-xs text-zinc-400 whitespace-nowrap">Parcelas:</label>
                  <input
                    type="number"
                    min="2"
                    max="60"
                    value={totalInstallments}
                    onChange={(e) => setTotalInstallments(e.target.value)}
                    className="w-20 rounded-md bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
                  />
                  {installmentPreview && (
                    <span className="text-xs text-sky-400 tabular-nums">
                      ({installmentPreview})
                    </span>
                  )}
                </div>
              )}

              {mode === 'recurring' && (
                <div className="flex items-center gap-3">
                  <label className="text-xs text-zinc-400 whitespace-nowrap">
                    Repetir nos próximos:
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={recurringMonths}
                    onChange={(e) => setRecurringMonths(e.target.value)}
                    className="w-20 rounded-md bg-zinc-900 border border-zinc-700 px-2.5 py-1.5 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
                  />
                  <span className="text-xs text-amber-400">meses (como pendente)</span>
                </div>
              )}
            </div>
          )}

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
              {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Adicionar lançamento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
