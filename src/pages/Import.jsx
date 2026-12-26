import React, { useCallback, useEffect, useState } from 'react';
import {
  FileUp,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { api } from '../services/api';
import { formatCurrency } from '../utils/format';

export default function Import({ onDataChanged }) {
  const [activeTab, setActiveTab] = useState('import'); // 'import' | 'rules'
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [rules, setRules] = useState([]);

  // Import state
  const [targetAccountId, setTargetAccountId] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [previewItems, setPreviewItems] = useState([]);
  const [previewFormat, setPreviewFormat] = useState('');
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);

  // Rule form state
  const [newKeyword, setNewKeyword] = useState('');
  const [newRuleCategoryId, setNewRuleCategoryId] = useState('');

  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [accRes, catRes, ruleRes] = await Promise.all([
        api.getAccounts(),
        api.getCategories(),
        api.getImportRules(),
      ]);
      const accs = accRes.accounts || [];
      setAccounts(accs);
      setTargetAccountId((prev) => prev || (accs[0]?.id ? String(accs[0].id) : ''));

      const cats = catRes.categories || [];
      setCategories(cats);
      setNewRuleCategoryId((prev) => prev || (cats[0]?.id ? String(cats[0].id) : ''));

      setRules(ruleRes.rules || []);
    } catch (err) {
      setError(err.message || 'Erro ao carregar dados de importação.');
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const showSuccess = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 4000);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setRawContent(String(ev.target?.result || ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handlePreview = async () => {
    if (!rawContent.trim()) {
      setError('Selecione um arquivo OFX/CSV ou cole o conteúdo no campo abaixo.');
      return;
    }
    setParsing(true);
    setError('');
    try {
      const res = await api.previewImport({ content: rawContent, fileName });
      setPreviewItems(res.items || []);
      setPreviewFormat(res.format || '');
      if (res.totalFound === 0) {
        setError('Nenhum lançamento válido encontrado no arquivo enviado.');
      } else {
        showSuccess(
          `${res.totalFound} lançamento(s) detectado(s) via ${res.format} (${res.matchedCount} auto-categorizados).`
        );
      }
    } catch (err) {
      setError(err.message || 'Erro ao interpretar o arquivo.');
    } finally {
      setParsing(false);
    }
  };

  const updatePreviewRow = (index, field, value) => {
    setPreviewItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const toggleAllSelected = (checked) => {
    setPreviewItems((prev) => prev.map((item) => ({ ...item, selected: checked })));
  };

  const handleCommitImport = async () => {
    const selected = previewItems.filter((item) => item.selected);
    if (!targetAccountId) {
      setError('Selecione a conta de destino.');
      return;
    }
    if (selected.length === 0) {
      setError('Selecione pelo menos um lançamento para importar.');
      return;
    }

    setCommitting(true);
    setError('');
    try {
      const res = await api.commitImport({
        accountId: Number(targetAccountId),
        items: selected,
      });
      showSuccess(`${res.importedCount} lançamento(s) importado(s) para "${res.accountName}".`);
      setPreviewItems([]);
      setRawContent('');
      setFileName('');
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Erro ao salvar lançamentos importados.');
    } finally {
      setCommitting(false);
    }
  };

  const handleAddRule = async (e) => {
    e.preventDefault();
    if (!newKeyword.trim() || !newRuleCategoryId) {
      setError('Informe a palavra-chave e selecione a categoria.');
      return;
    }
    setError('');
    try {
      await api.createImportRule({
        keyword: newKeyword.trim(),
        categoryId: Number(newRuleCategoryId),
      });
      setNewKeyword('');
      showSuccess('Regra de auto-categorização adicionada.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Erro ao adicionar regra.');
    }
  };

  const handleDeleteRule = async (rule) => {
    try {
      await api.deleteImportRule(rule.id);
      showSuccess(`Regra "${rule.keyword}" removida.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Erro ao remover regra.');
    }
  };

  const selectedCount = previewItems.filter((i) => i.selected).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Importação e Regras
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Importe extratos OFX ou CSV com pré-visualização editável e auto-categorização.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-lg bg-zinc-900 border border-zinc-800 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'import'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileUp className="h-4 w-4" />
            Importar OFX/CSV
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === 'rules'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Wand2 className="h-4 w-4" />
            Regras ({rules.length})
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

      {activeTab === 'import' ? (
        <div className="space-y-5">
          {/* Upload / Paste Card */}
          <section className="rounded-xl bg-zinc-900 border border-zinc-800 p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Conta / Cartão de destino
                </label>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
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

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Selecionar arquivo (.ofx ou .csv)
                </label>
                <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-700 bg-zinc-950 px-4 py-2 text-sm text-zinc-300 hover:border-sky-500/60 hover:text-sky-300 cursor-pointer transition-colors">
                  <Upload className="h-4 w-4" />
                  <span className="truncate">{fileName || 'Escolher arquivo do computador'}</span>
                  <input
                    type="file"
                    accept=".ofx,.csv,.txt"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Ou cole o conteúdo OFX / CSV diretamente
              </label>
              <textarea
                rows={5}
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                placeholder={`Exemplo CSV:\nData;Descrição;Valor\n26/12/2026;IFOOD *RESTAURANTE;-45,90\n26/12/2026;UBER *VIAGEM;-22,50`}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handlePreview}
                disabled={parsing}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {parsing ? 'Analisando...' : 'Pré-visualizar importação'}
              </button>
            </div>
          </section>

          {/* Editable Preview Table */}
          {previewItems.length > 0 && (
            <section className="rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    Pré-visualização Editável ({previewFormat})
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                    {selectedCount} de {previewItems.length} selecionado(s) para importar
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCommitImport}
                  disabled={committing || selectedCount === 0}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {committing ? 'Salvando...' : `Importar ${selectedCount} item(s)`}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-zinc-950/60 uppercase tracking-wider text-zinc-500">
                      <th className="px-3 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={selectedCount === previewItems.length}
                          onChange={(e) => toggleAllSelected(e.target.checked)}
                          className="accent-sky-500"
                        />
                      </th>
                      <th className="px-3 py-3">Data</th>
                      <th className="px-3 py-3">Descrição</th>
                      <th className="px-3 py-3">Tipo</th>
                      <th className="px-3 py-3">Categoria (Auto)</th>
                      <th className="px-3 py-3 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80">
                    {previewItems.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-zinc-800/20">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={item.selected}
                            onChange={(e) =>
                              updatePreviewRow(idx, 'selected', e.target.checked)
                            }
                            className="accent-sky-500"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="date"
                            value={item.date}
                            onChange={(e) => updatePreviewRow(idx, 'date', e.target.value)}
                            className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-zinc-200 focus:outline-none focus:border-sky-500"
                          />
                        </td>
                        <td className="px-3 py-2.5 min-w-[200px]">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) =>
                              updatePreviewRow(idx, 'description', e.target.value)
                            }
                            className="w-full rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-zinc-100 focus:outline-none focus:border-sky-500"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={item.type}
                            onChange={(e) => updatePreviewRow(idx, 'type', e.target.value)}
                            className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-zinc-200 focus:outline-none focus:border-sky-500"
                          >
                            <option value="expense">Despesa</option>
                            <option value="income">Receita</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={item.categoryId ?? ''}
                            onChange={(e) =>
                              updatePreviewRow(
                                idx,
                                'categoryId',
                                e.target.value ? Number(e.target.value) : null
                              )
                            }
                            className="rounded bg-zinc-950 border border-zinc-800 px-2 py-1 text-zinc-200 focus:outline-none focus:border-sky-500"
                          >
                            <option value="">Sem categoria</option>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                            item.type === 'income' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      ) : (
        /* CRUD import_rules */
        <div className="space-y-5">
          <form
            onSubmit={handleAddRule}
            className="rounded-xl bg-zinc-900 border border-zinc-800 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Palavra-chave (case-insensitive)
              </label>
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                placeholder="Ex: NETFLIX, SPOTIFY..."
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Categoria automática
              </label>
              <select
                value={newRuleCategoryId}
                onChange={(e) => setNewRuleCategoryId(e.target.value)}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-sky-500"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.type === 'income' ? 'Receita' : 'Despesa'})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Adicionar regra
            </button>
          </form>

          <section className="rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden">
            {rules.length === 0 ? (
              <div className="p-8 text-center text-sm text-zinc-500">
                Nenhuma regra cadastrada.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800">
                {rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-zinc-800/20"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="px-2.5 py-1 rounded-md bg-zinc-950 border border-zinc-800 text-xs font-mono text-sky-300">
                        {rule.keyword}
                      </span>
                      <span className="text-zinc-500 text-xs">→</span>
                      <span className="inline-flex items-center gap-2 text-sm text-zinc-200 truncate">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: rule.categoryColor }}
                        />
                        {rule.categoryName}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteRule(rule)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      title="Excluir regra"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
