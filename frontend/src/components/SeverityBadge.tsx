import React from 'react';

const STYLES: Record<string, string> = {
  high: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  low: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40',
  none: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  error: 'bg-red-500/15 text-red-300 border-red-500/40',
};

export function SeverityBadge({ severity }: { severity: string }) {
  const key = (severity || 'none').toLowerCase();
  const cls = STYLES[key] || STYLES.none;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider rounded border ${cls}`}>
      {key === 'none' ? 'Clear' : key}
    </span>
  );
}
