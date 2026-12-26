import React from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  Wallet,
  Tags,
  FileUp,
  Settings,
  ShieldCheck,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, ready: true },
  { id: 'transactions', label: 'Lançamentos', icon: ArrowLeftRight, ready: true },
  { id: 'accounts', label: 'Contas e Cartões', icon: Wallet, ready: true },
  { id: 'categories', label: 'Categorias', icon: Tags, ready: true },
  { id: 'import', label: 'Importar e Regras', icon: FileUp, ready: true },
  { id: 'settings', label: 'Configurações', icon: Settings, ready: true },
];

export default function Sidebar({ activePage, onSelectPage, apiStatus }) {
  return (
    <aside className="w-64 shrink-0 border-r border-zinc-800 bg-zinc-900 flex flex-col justify-between min-h-screen">
      <div>
        {/* Brand */}
        <div className="px-5 py-6 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center">
              <Wallet className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-zinc-100 tracking-tight">
                Finanças Desktop
              </h1>
              <p className="text-xs text-zinc-500">100% offline • SQLite local</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectPage(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-zinc-800 text-zinc-100 border border-zinc-700/80'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-[18px] w-[18px] ${
                      isActive ? 'text-sky-400' : 'text-zinc-500'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>

                {!item.ready && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-800/80 text-zinc-500 border border-zinc-700/50">
                    {item.stage}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer status */}
      <div className="p-4 border-t border-zinc-800">
        <div className="rounded-xl bg-zinc-950/70 border border-zinc-800 p-3 flex items-center gap-3">
          <div
            className={`h-8 w-8 rounded-lg flex items-center justify-center border ${
              apiStatus === 'online'
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : apiStatus === 'error'
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-200 truncate">
              {apiStatus === 'online'
                ? 'API Local Conectada'
                : apiStatus === 'error'
                ? 'API Indisponível'
                : 'Conectando...'}
            </p>
            <p className="text-[11px] text-zinc-500 tabular-nums">127.0.0.1:3001</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
