'use client';

import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentWorkspace } from '@/hooks/use-current-workspace';
import { useCreateWorkspace } from '@/lib/queries';
import { useWorkspaceStore } from '@/lib/workspace-store';
import { cn, initials } from '@/lib/utils';

export function WorkspaceSwitcher() {
  const { workspace, workspaces, isLoading } = useCurrentWorkspace();
  const setCurrent = useWorkspaceStore((s) => s.setCurrentWorkspace);
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  if (isLoading) return <Skeleton className="h-10 w-full rounded-lg" />;

  const select = (id: string) => {
    setCurrent(id);
    // Drop cached data from the previous workspace so nothing bleeds across.
    qc.removeQueries({ predicate: (q) => q.queryKey[0] === 'workspace' });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-surface-2/60 px-2.5 py-2 text-left transition-colors hover:border-border-strong"
            aria-label="Switch workspace"
          >
            <span className="grid size-6 place-items-center rounded-md bg-gradient-to-br from-primary/80 to-cyan/70 text-[10px] font-semibold text-white">
              {initials(workspace?.name ?? '?')}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">{workspace?.name ?? 'No workspace'}</span>
              <span className="block text-[11px] capitalize text-muted">{workspace?.role}</span>
            </span>
            <ChevronsUpDown className="size-3.5 text-muted" aria-hidden />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-56">
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((w) => (
            <DropdownMenuItem key={w.id} onSelect={() => select(w.id)}>
              <span className="min-w-0 flex-1 truncate">{w.name}</span>
              <span className="text-[11px] capitalize text-subtle">{w.role}</span>
              <Check className={cn('!size-3.5', w.id === workspace?.id ? 'opacity-100' : 'opacity-0')} aria-hidden />
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
            <Plus /> Create workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={select} />
    </>
  );
}

function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  const create = useCreateWorkspace();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) return setError('Name must be 2–80 characters');
    if (/[<>]/.test(trimmed)) return setError('Name contains invalid characters');
    setError(undefined);
    create.mutate(trimmed, {
      onSuccess: (ws) => {
        toast.success(`Workspace “${ws.name}” created`);
        onCreated(ws.id);
        setName('');
        onOpenChange(false);
      },
      onError: (err) => setError(err.message),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Create workspace" description="Workspaces isolate agents, datasets, runs and credentials.">
        <form method="post" onSubmit={submit} className="space-y-4" noValidate>
          <Field id="ws-name" label="Name" error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Platform Team" autoFocus maxLength={80} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending}>
              Create
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
