'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useAuthStore } from './auth-store';
import type { AuditLogEntry, CursorPage, Member, Role, SessionInfo, User, WorkspaceDetail, WorkspaceSummary } from './types';

export const qk = {
  workspaces: ['workspaces'] as const,
  workspace: (id: string) => ['workspace', id] as const,
  members: (id: string) => ['workspace', id, 'members'] as const,
  audit: (id: string) => ['workspace', id, 'audit'] as const,
  me: ['me'] as const,
  sessions: ['me', 'sessions'] as const,
};

export function useWorkspaces() {
  const status = useAuthStore((s) => s.status);
  return useQuery({ queryKey: qk.workspaces, queryFn: () => api<WorkspaceSummary[]>('/workspaces'), enabled: status === 'authenticated' });
}

export function useWorkspace(id: string | null) {
  return useQuery({ queryKey: qk.workspace(id ?? ''), queryFn: () => api<WorkspaceDetail>(`/workspaces/${id}`), enabled: !!id });
}

export function useMembers(id: string | null) {
  return useQuery({ queryKey: qk.members(id ?? ''), queryFn: () => api<Member[]>(`/workspaces/${id}/members`), enabled: !!id });
}

export function useAuditLogs(id: string | null, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: qk.audit(id ?? ''),
    queryFn: ({ pageParam }) =>
      api<CursorPage<AuditLogEntry>>(`/workspaces/${id}/audit-logs?limit=20${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !!id && enabled,
  });
}

export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<WorkspaceSummary>('/workspaces', { method: 'POST', body: { name } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.workspaces }),
  });
}

export function useRenameWorkspace(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<WorkspaceSummary>(`/workspaces/${id}`, { method: 'PATCH', body: { name } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.workspaces });
      void qc.invalidateQueries({ queryKey: qk.workspace(id) });
      void qc.invalidateQueries({ queryKey: qk.audit(id) });
    },
  });
}

export function useDeleteWorkspace(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (confirmName: string) => api<void>(`/workspaces/${id}`, { method: 'DELETE', body: { confirmName } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.workspaces }),
  });
}

export function useAddMember(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; role: Role }) => api<Member>(`/workspaces/${id}/members`, { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.members(id) });
      void qc.invalidateQueries({ queryKey: qk.workspace(id) });
      void qc.invalidateQueries({ queryKey: qk.audit(id) });
    },
  });
}

export function useUpdateMember(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { memberId: string; role: Role }) =>
      api<Member>(`/workspaces/${id}/members/${input.memberId}`, { method: 'PATCH', body: { role: input.role } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.members(id) });
      void qc.invalidateQueries({ queryKey: qk.audit(id) });
    },
  });
}

export function useRemoveMember(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => api<void>(`/workspaces/${id}/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.members(id) });
      void qc.invalidateQueries({ queryKey: qk.workspace(id) });
      void qc.invalidateQueries({ queryKey: qk.workspaces });
      void qc.invalidateQueries({ queryKey: qk.audit(id) });
    },
  });
}

export function useUpdateProfile() {
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: (name: string) => api<User>('/users/me', { method: 'PATCH', body: { name } }),
    onSuccess: (user) => setUser(user),
  });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api<{ accessToken: string }>('/users/me/password', { method: 'POST', body: input }),
    onSuccess: (data) => {
      useAuthStore.getState().setSession(data.accessToken);
      void qc.invalidateQueries({ queryKey: qk.sessions });
    },
  });
}

export function useSessions() {
  return useQuery({ queryKey: qk.sessions, queryFn: () => api<SessionInfo[]>('/users/me/sessions') });
}

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api<void>(`/users/me/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.sessions }),
  });
}

export function useRevokeOtherSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/users/me/sessions/revoke-others', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.sessions }),
  });
}
