import React, { useEffect, useState } from 'react';
import {
  Database,
  Download,
  FileSpreadsheet,
  ShieldCheck,
  HardDrive,
} from 'lucide-react';
import { api } from '../services/api';

export default function Settings() {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBackupInfo()
      .then((res) => setInfo(res))
      .catch((err) => setError(err.message || 'Erro ao carregar informações do banco local.'));
  }, []);

  const handleDownloadDb = () => {
    window.open(api.getDownloadDbUrl(), '_blank', 'noopener,noreferrer');
  };

  const handleExportCsv = () => {
    window.open(api.getExportCsvUrl(), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">
          Configurações e Backup
        </h2>
        <p className="text-sm text-zinc-400 mt-0.5">
          Seus dados ficam armazenados 100% localmente em SQLite, sem nuvem ou telemetria.
        </p>
      </header>

      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-sm text-rose-400">
          {error}
        </div>
      )}

      {/* Export Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-zinc-100">
              Backup do Banco SQLite (.db)
            </h3>
            <p className="text-sm text-zinc-400">
              Baixa uma cópia íntegra e consistente do arquivo <code className="text-zinc-200">financas.db</code> com todas as contas, categorias, regras e lançamentos.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadDb}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-medium text-zinc-950 hover:bg-sky-400 transition-colors"
          >
            <Download className="h-4 w-4" />
            Baixar cópia financas.db
          </button>
        </div>

        <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-zinc-100">
              Exportar Lançamentos (.csv)
            </h3>
            <p className="text-sm text-zinc-400">
              Gera uma planilha CSV em UTF-8 com ponto-e-vírgula (compatível com Excel BR e LibreOffice) contendo todo o histórico.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-sm font-medium text-emerald-300 hover:bg-emerald-500/25 transition-colors"
          >
            <Download className="h-4 w-4" />
            Exportar CSV completo
          </button>
        </div>
      </section>

      {/* Local DB Info */}
      <section className="rounded-xl bg-zinc-900 border border-zinc-800 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <HardDrive className="h-5 w-5 text-indigo-400" />
          <h3 className="text-sm font-semibold text-zinc-100">Informações do Armazenamento Local</h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3.5">
            <p className="text-xs text-zinc-500">Contas / Cartões</p>
            <p className="text-xl font-semibold text-zinc-100 tabular-nums mt-1">
              {info?.counts?.accounts ?? '—'}
            </p>
          </div>
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3.5">
            <p className="text-xs text-zinc-500">Categorias</p>
            <p className="text-xl font-semibold text-zinc-100 tabular-nums mt-1">
              {info?.counts?.categories ?? '—'}
            </p>
          </div>
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3.5">
            <p className="text-xs text-zinc-500">Lançamentos</p>
            <p className="text-xl font-semibold text-zinc-100 tabular-nums mt-1">
              {info?.counts?.transactions ?? '—'}
            </p>
          </div>
          <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3.5">
            <p className="text-xs text-zinc-500">Regras de importação</p>
            <p className="text-xl font-semibold text-zinc-100 tabular-nums mt-1">
              {info?.counts?.importRules ?? '—'}
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-zinc-950/70 border border-zinc-800 p-3.5 flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-300">Caminho ativo do banco SQLite</p>
            <p className="text-xs font-mono text-zinc-500 truncate mt-0.5">
              {info?.dbPath || 'Carregando...'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
