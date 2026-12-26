import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  Tags,
  CheckCircle2,
  AlertCircle,
  CornerDownRight,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { api } from '../services/api';
import {
  formatCurrency,
  formatMonthTitle,
  getBudgetBarColor,
  shiftMonth,
} from '../utils/format';

const COLOR_PRESETS = [
  '#f43f5e',
  '#818cf8',
  '#38bdf8',
  '#fbbf24',
  '#c084fc',
  '#10b981',
  '#34d399',
  '#f97316',
  '#ec4899',
  '#14b8a6',
];

const ICON_OPTIONS = [
  'tag',
  'utensils',
  'home',
  'car',
  'heart-pulse',
  'gamepad-2',
  'briefcase',
  'trending-up',
  'shopping-bag',
  'graduation-cap',
  'plane',
  'zap',
];

function CategoryModal({
  open,
  initialCategory,
  defaultType,
  defaultParentId,
  allCategories,
  onClose,
  onSave,
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('expense');
  const [parentId, setParentId] = useState('');
  const [monthlyBudget, setMonthlyBudget] = useState('0');
  const [color, setColor] = useState('#f43f5e');
  const [icon, setIcon] = useState('tag');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialCategory) {
      setName(initialCategory.name || '');
      setType(initialCategory.type || 'expense');
      setParentId(initialCategory.parentId ? String(initialCategory.parentId) : '');
      setMonthlyBudget(String(initialCategory.monthlyBudget ?? 0));
      setColor(initialCategory.color || '#f43f5e');
      setIcon(initialCategory.icon || 'tag');
    } else {
      setName('');
      setType(defaultType || 'expense');
      setParentId(defaultParentId ? String(defaultParentId) : '');
      setMonthlyBudget('0');
      setColor(defaultType === 'income' ? '#10b981' : '#f43f5e');
      setIcon('tag');
    }
  }, [open, initialCategory, defaultType, defaultParentId]);

  const parentOptions = useMemo(() => {
    return allCategories.filter(
      (c) =>
        c.type === type &&
        c.parentId === null &&
        (!initialCategory || c.id !== initialCategory.id)
    );
  }, [allCategories, type, initialCategory]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome da categoria.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        type,
        parentId: parentId ? Number(parentId) : null,
        monthlyBudget:
          type === 'expense' ? Number(String(monthlyBudget).replace(',', '.')) || 0 : 0,
        color,
        icon,
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erro ao salvar categoria.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-xl bg-zinc-900 border border-zinc-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <h3 className="text-base font-semibold text-zinc-100">
            {initialCategory
              ? 'Editar categoria'
              : defaultParentId
              ? 'Nova subcategoria'
              : 'Nova categoria'}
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
              placeholder="Ex: Supermercado, Streaming..."
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Tipo</label>
              <select
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setParentId('');
                }}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
              >
                <option value="expense">Despesa</option>
                <option value="income">Receita</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Categoria pai
              </label>
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
              >
                <option value="">Principal (nenhuma)</option>
                {parentOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {type === 'expense' && (
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Teto mensal de orçamento (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 tabular-nums focus:outline-none focus:border-sky-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">Ícone</label>
            <select
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
            >
              {ICON_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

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
                  aria-label={`Cor ${preset}`}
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
              {saving ? 'Salvando...' : initialCategory ? 'Salvar alterações' : 'Criar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function getPercentTextColor(percent) {
  if (percent >= 100) return 'text-rose-400';
  if (percent >= 75) return 'text-amber-400';
  return 'text-emerald-400';
}

export default function Categories({ month, onMonthChange, onDataChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [activeTab, setActiveTab] = useState('expense');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [defaultParentId, setDefaultParentId] = useState(null);

  const loadCategories = useCallback(async (targetMonth) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.getCategories(targetMonth);
      setData(response);
    } catch (err) {
      setError(err.message || 'Erro ao carregar categorias.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories(month);
  }, [month, loadCategories]);

  const showSuccess = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3500);
  };

  const allCategories = data?.categories || [];
  const expenseSummary = data?.expenseSummary || {
    totalBudget: 0,
    totalSpent: 0,
    percentOfBudget: 0,
  };

  const grouped = useMemo(() => {
    const filtered = allCategories.filter((c) => c.type === activeTab);
    const parents = filtered.filter((c) => c.parentId === null);
    const childrenByParent = new Map();

    for (const cat of filtered) {
      if (cat.parentId !== null) {
        const list = childrenByParent.get(cat.parentId) || [];
        list.push(cat);
        childrenByParent.set(cat.parentId, list);
      }
    }

    return parents.map((parent) => ({
      ...parent,
      children: childrenByParent.get(parent.id) || [],
    }));
  }, [allCategories, activeTab]);

  const handleSave = async (payload) => {
    if (editingCategory) {
      await api.updateCategory(editingCategory.id, payload);
      showSuccess('Categoria atualizada com sucesso.');
    } else {
      await api.createCategory(payload);
      showSuccess('Categoria criada com sucesso.');
    }
    await loadCategories(month);
    onDataChanged?.();
  };

  const handleDelete = async (cat) => {
    const ok = window.confirm(
      `Excluir a categoria "${cat.name}"? Lançamentos vinculados ficarão sem categoria e subcategorias virarão principais.`
    );
    if (!ok) return;
    try {
      await api.deleteCategory(cat.id);
      showSuccess(`"${cat.name}" removida.`);
      await loadCategories(month);
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Erro ao excluir categoria.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Categorias e Orçamentos
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Organize subcategorias e acompanhe os tetos mensais de gasto.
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
              setEditingCategory(null);
              setDefaultParentId(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-3.5 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Nova categoria</span>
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

      {/* Overall Expense Budget Bar */}
      <section className="rounded-xl bg-zinc-900 border border-zinc-800 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              Orçamento consolidado de despesas ({formatMonthTitle(month)})
            </p>
            <p className="text-lg font-semibold text-zinc-100 tabular-nums mt-0.5">
              {formatCurrency(expenseSummary.totalSpent)}{' '}
              <span className="text-sm font-normal text-zinc-500">
                de {formatCurrency(expenseSummary.totalBudget)}
              </span>
            </p>
          </div>
          <span
            className={`text-sm font-semibold tabular-nums ${getPercentTextColor(
              expenseSummary.percentOfBudget
            )}`}
          >
            {Math.round(expenseSummary.percentOfBudget)}% utilizado
          </span>
        </div>

        <div className="h-2.5 rounded-full bg-zinc-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${getBudgetBarColor(
              expenseSummary.percentOfBudget
            )}`}
            style={{ width: `${Math.min(expenseSummary.percentOfBudget, 100)}%` }}
          />
        </div>

        <div className="flex items-center gap-4 text-[11px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            &lt; 75% dentro do teto
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            75%–99% atenção
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            &ge; 100% estourado
          </span>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('expense')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            activeTab === 'expense'
              ? 'bg-rose-500/15 border border-rose-500/30 text-rose-300'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
          }`}
        >
          <TrendingDown className="h-4 w-4" />
          Despesas
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('income')}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
            activeTab === 'income'
              ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 border border-transparent'
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          Receitas
        </button>
      </div>

      {/* Category List */}
      {loading && !data ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-zinc-900 border border-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-xl bg-zinc-900 border border-dashed border-zinc-800 p-10 text-center">
          <Tags className="h-8 w-8 text-zinc-600 mx-auto mb-2" />
          <p className="text-sm text-zinc-400">Nenhuma categoria encontrada nesta aba.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map((cat) => {
            const pct = cat.percentOfBudget ?? 0;

            return (
              <div
                key={cat.id}
                className="rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden"
              >
                {/* Parent Row */}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-3.5 w-3.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-zinc-100 truncate">
                          {cat.name}
                        </h4>
                        <p className="text-xs text-zinc-500">
                          {cat.children.length > 0
                            ? `${cat.children.length} ${
                                cat.children.length === 1 ? 'subcategoria' : 'subcategorias'
                              }`
                            : 'Categoria principal'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p
                          className={`text-sm font-semibold tabular-nums ${
                            activeTab === 'income' ? 'text-emerald-400' : 'text-zinc-100'
                          }`}
                        >
                          {formatCurrency(cat.totalSpent)}
                        </p>
                        {activeTab === 'expense' && (
                          <p className="text-[11px] text-zinc-500 tabular-nums">
                            {cat.monthlyBudget > 0
                              ? `Teto: ${formatCurrency(cat.monthlyBudget)}`
                              : 'Sem teto definido'}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(null);
                            setDefaultParentId(cat.id);
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-sky-400 hover:bg-sky-500/10 transition-colors"
                          title="Adicionar subcategoria"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(cat);
                            setDefaultParentId(null);
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                          title="Editar"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(cat)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          title="Excluir"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {activeTab === 'expense' && cat.monthlyBudget > 0 && (
                    <div className="flex items-center gap-3">
                      <div className="h-2 flex-1 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${getBudgetBarColor(pct)}`}
                          style={{ width: `${Math.min(pct, 100)}%` }}
                        />
                      </div>
                      <span
                        className={`text-xs font-medium tabular-nums w-12 text-right ${getPercentTextColor(
                          pct
                        )}`}
                      >
                        {Math.round(pct)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Subcategories */}
                {cat.children.length > 0 && (
                  <div className="border-t border-zinc-800 bg-zinc-950/40 divide-y divide-zinc-800/70">
                    {cat.children.map((sub) => {
                      const subPct = sub.percentOfBudget ?? 0;
                      return (
                        <div
                          key={sub.id}
                          className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pl-2">
                            <CornerDownRight className="h-3.5 w-3.5 text-zinc-600 shrink-0" />
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: sub.color }}
                            />
                            <span className="text-sm text-zinc-300 truncate">{sub.name}</span>
                          </div>

                          <div className="flex items-center gap-4 shrink-0">
                            {activeTab === 'expense' && sub.monthlyBudget > 0 && (
                              <div className="hidden sm:flex items-center gap-2 w-32">
                                <div className="h-1.5 flex-1 rounded-full bg-zinc-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${getBudgetBarColor(subPct)}`}
                                    style={{ width: `${Math.min(subPct, 100)}%` }}
                                  />
                                </div>
                                <span
                                  className={`text-[10px] tabular-nums w-8 text-right ${getPercentTextColor(
                                    subPct
                                  )}`}
                                >
                                  {Math.round(subPct)}%
                                </span>
                              </div>
                            )}

                            <span className="text-xs font-medium text-zinc-300 tabular-nums">
                              {formatCurrency(sub.ownSpent)}
                            </span>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCategory(sub);
                                  setDefaultParentId(null);
                                  setModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                                title="Editar subcategoria"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(sub)}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                                title="Excluir subcategoria"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <CategoryModal
        open={modalOpen}
        initialCategory={editingCategory}
        defaultType={activeTab}
        defaultParentId={defaultParentId}
        allCategories={allCategories}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}
