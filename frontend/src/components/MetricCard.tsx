import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { SpotlightCard } from './ui/SpotlightCard';
import { NumberTicker } from './ui/NumberTicker';

interface MetricCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  accent?: 'cyan' | 'teal' | 'amber' | 'rose' | 'emerald';
}

const ACCENTS = {
  cyan: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
  teal: 'text-teal-400 border-teal-500/30 bg-teal-500/10',
  amber: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
  rose: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
  emerald: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
};

export function MetricCard({ label, value, sublabel, icon: Icon, accent = 'cyan' }: MetricCardProps) {
  return (
    <SpotlightCard className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
          <p className="text-2xl font-semibold text-white mt-1 tracking-tight tabular-nums">
            {typeof value === 'number' ? <NumberTicker value={value} /> : value}
          </p>
          {sublabel && <p className="text-xs text-slate-500 mt-1 truncate">{sublabel}</p>}
        </div>
        <div className={`w-9 h-9 rounded-md border flex items-center justify-center shrink-0 ${ACCENTS[accent]}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
    </SpotlightCard>
  );
}
