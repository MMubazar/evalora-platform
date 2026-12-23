import { passwordStrength } from '@/lib/validation';
import { cn } from '@/lib/utils';

export function PasswordMeter({ value }: { value: string }) {
  if (!value) return null;
  const { score, label } = passwordStrength(value);
  const color = score <= 1 ? 'bg-danger' : score === 2 ? 'bg-warning' : 'bg-success';
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn('h-1 flex-1 rounded-full bg-surface-3', i < score && color)} />
        ))}
      </div>
      <span className="w-14 text-right text-[11px] text-muted">{label}</span>
    </div>
  );
}
