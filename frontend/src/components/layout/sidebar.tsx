'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '@/components/brand/logo';
import { cn } from '@/lib/utils';
import { NAV } from './nav';
import { WorkspaceSwitcher } from './workspace-switcher';

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center px-4">
        <Link href="/dashboard" onClick={onNavigate} aria-label="AgentReliability home">
          <Logo />
        </Link>
      </div>
      <div className="px-3 pb-3">
        <WorkspaceSwitcher />
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-6" aria-label="Main">
        {NAV.map((group) => (
          <div key={group.section}>
            <p className="mb-1.5 px-2 text-[11px] font-medium uppercase tracking-wider text-subtle">{group.section}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                if (item.phase) {
                  return (
                    <li key={item.href}>
                      <span
                        aria-disabled="true"
                        title={`Arrives in phase ${item.phase}`}
                        className="flex cursor-not-allowed items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] text-subtle"
                      >
                        <Icon className="size-4" aria-hidden />
                        <span className="flex-1">{item.label}</span>
                        <span className="rounded border border-border px-1 font-mono text-[10px]">P{item.phase}</span>
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] transition-colors',
                        active ? 'bg-surface-2 font-medium text-foreground' : 'text-muted hover:bg-surface-2/60 hover:text-foreground',
                      )}
                    >
                      {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" aria-hidden />}
                      <Icon className={cn('size-4', active && 'text-primary')} aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-border bg-surface/60 backdrop-blur lg:block">
      <SidebarContent />
    </aside>
  );
}
