import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MetricCardProps {
  label: string;
  value: string | number | null;
  icon: LucideIcon;
  /** Shown instead of a value when there is no backing data. */
  emptyHint?: string;
  className?: string;
}

/** Renders "—" rather than a fabricated number when no persisted data exists. */
export function MetricCard({ label, value, icon: Icon, emptyHint = 'No data yet', className }: MetricCardProps) {
  const empty = value === null || value === undefined;
  return (
    <div className={cn('rounded-xl border border-border bg-surface px-4 py-3.5', className)}>
      <div className="flex items-center justify-between">
        <span className="text-[12px] text-muted">{label}</span>
        <Icon className="size-3.5 text-subtle" aria-hidden />
      </div>
      <div className={cn('mt-2 font-mono text-xl font-semibold tabular-nums', empty && 'text-subtle')}>{empty ? '—' : value}</div>
      {empty && <div className="mt-0.5 text-[11px] text-subtle">{emptyHint}</div>}
    </div>
  );
}
