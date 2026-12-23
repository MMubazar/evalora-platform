'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="grid min-h-[60vh] place-items-center px-6 text-center">
      <div>
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-1 text-sm text-muted">The error was logged. You can retry this view.</p>
        {error.digest && <p className="mt-2 font-mono text-[11px] text-subtle">ref {error.digest}</p>}
        <Button className="mt-5" variant="secondary" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
