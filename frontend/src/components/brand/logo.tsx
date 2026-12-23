import { cn } from '@/lib/utils';

/** Mark: three nodes in a verified loop — agent, tool, grader. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-7', className)} aria-hidden>
      <defs>
        <linearGradient id="ar-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c5cff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="url(#ar-g)" opacity="0.14" />
      <rect x="1.5" y="1.5" width="29" height="29" rx="7.5" fill="none" stroke="url(#ar-g)" strokeOpacity="0.5" />
      <path d="M10 21 L16 10 L22 21 Z" fill="none" stroke="url(#ar-g)" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="16" cy="10" r="2.6" fill="#7c5cff" />
      <circle cx="10" cy="21" r="2.6" fill="#818cf8" />
      <circle cx="22" cy="21" r="2.6" fill="#22d3ee" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">
        Agent<span className="text-muted">Reliability</span>
      </span>
    </span>
  );
}
