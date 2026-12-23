'use client';

import { useEffect, useMemo } from 'react';
import { useWorkspaces } from '@/lib/queries';
import { useWorkspaceStore } from '@/lib/workspace-store';
import type { WorkspaceSummary } from '@/lib/types';

/** Resolves the persisted workspace selection against the live membership list. */
export function useCurrentWorkspace(): {
  workspace: WorkspaceSummary | null;
  workspaces: WorkspaceSummary[];
  isLoading: boolean;
  error: unknown;
  refetch: () => void;
} {
  const { data, isLoading, error, refetch } = useWorkspaces();
  const { currentWorkspaceId, setCurrentWorkspace } = useWorkspaceStore();

  const workspace = useMemo(() => {
    if (!data?.length) return null;
    return data.find((w) => w.id === currentWorkspaceId) ?? data[0];
  }, [data, currentWorkspaceId]);

  useEffect(() => {
    if (workspace && workspace.id !== currentWorkspaceId) setCurrentWorkspace(workspace.id);
  }, [workspace, currentWorkspaceId, setCurrentWorkspace]);

  return { workspace, workspaces: data ?? [], isLoading, error, refetch: () => void refetch() };
}
