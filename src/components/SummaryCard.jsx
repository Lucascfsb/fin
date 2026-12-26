import React from 'react';
import { formatCurrency } from '../utils/format';

const TONE_STYLES = {
  sky: {
    iconWrap: 'bg-sky-500/10 border-sky-500/20 text-sky-400',
    value: 'text-sky-400',
  },
  indigo: {
    iconWrap: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-400',
    value: 'text-indigo-400',
  },
  emerald: {
    iconWrap: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    value: 'text-emerald-400',
  },
  rose: {
    iconWrap: 'bg-rose-500/10 border-rose-500/20 text-rose-400',
    value: 'text-rose-400',
  },
  amber: {
    iconWrap: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    value: 'text-amber-400',
  },
};

export default function SummaryCard({ title, value, subtitle, icon: Icon, tone = 'sky', loading = false }) {
  const style = TONE_STYLES[tone] || TONE_STYLES.sky;

  return (
    <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-5 flex flex-col justify-between transition-colors hover:border-zinc-700">
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-zinc-400">{title}</span>
        {Icon && (
          <div className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${style.iconWrap}`}>
            <Icon className="h-[18px] w-[18px]" />
          </div>
        )}
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="h-8 w-36 rounded-lg bg-zinc-800 animate-pulse" />
        ) : (
          <p className={`text-2xl font-semibold tracking-tight tabular-nums ${style.value}`}>
            {formatCurrency(value)}
          </p>
        )}
        {subtitle && (
          <p className="mt-1.5 text-xs text-zinc-500 tabular-nums">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
