import { AlertTriangle } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { Button } from './button';

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong';
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-8 text-center">
      <AlertTriangle className="size-5 text-danger" aria-hidden />
      <p className="text-sm font-medium">{message}</p>
      {requestId && <p className="font-mono text-[11px] text-subtle">request {requestId}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
