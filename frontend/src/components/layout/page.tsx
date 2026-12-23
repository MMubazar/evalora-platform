import type { ReactNode } from 'react';
import { Header } from './header';

export function Page({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <Header title={title} />
      <main className="relative flex-1">
        <div className="ambient-glow pointer-events-none absolute inset-x-0 top-0 h-72" aria-hidden />
        <div className="relative mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-8">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            {actions}
          </div>
          {children}
        </div>
      </main>
    </>
  );
}
