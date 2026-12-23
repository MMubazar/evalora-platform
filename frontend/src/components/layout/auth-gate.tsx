'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuthStore } from '@/lib/auth-store';
import { refreshSession } from '@/lib/api';
import { LogoMark } from '@/components/brand/logo';

/**
 * The access token lives in memory, so on a fresh page load we silently exchange the httpOnly
 * refresh cookie for a new one. Anonymous users are sent to /login with a safe return path.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'unknown') void refreshSession();
  }, [status]);

  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status !== 'authenticated') {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-3">
          <LogoMark className="size-9 animate-pulse-soft" />
          <span className="text-xs text-muted">Restoring your session…</span>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
