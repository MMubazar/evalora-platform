'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { History, LogOut, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Page } from '@/components/layout/page';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useCurrentWorkspace } from '@/hooks/use-current-workspace';
import {
  useAddMember,
  useAuditLogs,
  useDeleteWorkspace,
  useMembers,
  useRemoveMember,
  useRenameWorkspace,
  useUpdateMember,
} from '@/lib/queries';
import { useAuthStore } from '@/lib/auth-store';
import { useWorkspaceStore } from '@/lib/workspace-store';
import { can, canManageRole } from '@/lib/permissions';
import { auditLabel } from '@/lib/audit-labels';
import { ROLES, type Member, type Role, type WorkspaceSummary } from '@/lib/types';
import { formatRelative, initials } from '@/lib/utils';

const ROLE_TONE: Record<Role, 'primary' | 'cyan' | 'neutral' | 'success'> = {
  owner: 'primary',
  admin: 'cyan',
  developer: 'success',
  viewer: 'neutral',
};

export function WorkspaceSettingsView() {
  const { workspace, isLoading, error, refetch } = useCurrentWorkspace();

  if (error) {
    return (
      <Page title="Workspace settings">
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </Page>
    );
  }
  if (isLoading || !workspace) {
    return (
      <Page title="Workspace settings">
        <div className="space-y-6">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </Page>
    );
  }

  return (
    <Page title="Workspace settings" description="Manage the workspace, its members and their roles.">
      <div className="space-y-6">
        <GeneralCard key={`g-${workspace.id}`} workspace={workspace} />
        <MembersCard key={`m-${workspace.id}`} workspace={workspace} />
        {can(workspace.role, 'audit:read') && <AuditCard key={`a-${workspace.id}`} workspace={workspace} />}
        {can(workspace.role, 'workspace:delete') && <DangerCard key={`d-${workspace.id}`} workspace={workspace} />}
      </div>
    </Page>
  );
}

function GeneralCard({ workspace }: { workspace: WorkspaceSummary }) {
  const editable = can(workspace.role, 'workspace:update');
  const [name, setName] = useState(workspace.name);
  const [error, setError] = useState<string>();
  const rename = useRenameWorkspace(workspace.id);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const v = name.trim();
    if (v.length < 2 || v.length > 80) return setError('Name must be 2–80 characters');
    if (/[<>]/.test(v)) return setError('Name contains invalid characters');
    setError(undefined);
    rename.mutate(v, {
      onSuccess: () => toast.success('Workspace renamed'),
      onError: (err) => setError(err.message),
    });
  };

  return (
    <Card>
      <form method="post" onSubmit={save} noValidate>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>{editable ? 'Visible to every member of this workspace.' : 'Only owners and admins can edit these settings.'}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field id="ws-name" label="Workspace name" error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!editable} maxLength={80} />
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium">Workspace ID</p>
            <p className="flex h-9 items-center rounded-lg border border-border bg-surface-2 px-3 font-mono text-xs text-muted">{workspace.id}</p>
          </div>
        </CardContent>
        {editable && (
          <CardFooter>
            <Button type="submit" size="sm" loading={rename.isPending} disabled={name.trim() === workspace.name}>
              Save changes
            </Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}

function MembersCard({ workspace }: { workspace: WorkspaceSummary }) {
  const me = useAuthStore((s) => s.user);
  const members = useMembers(workspace.id);
  const manage = can(workspace.role, 'members:manage');
  const [inviteOpen, setInviteOpen] = useState(false);

  return (
    <Card id="members">
      <CardHeader className="flex-row items-center justify-between gap-4">
        <div>
          <CardTitle>Members</CardTitle>
          <CardDescription>Roles: owner · admin · developer · viewer.</CardDescription>
        </div>
        {manage && (
          <Button size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus /> Add member
          </Button>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {members.isLoading ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : members.error ? (
          <ErrorState error={members.error} onRetry={() => void members.refetch()} />
        ) : !members.data?.length ? (
          <EmptyState icon={Users} title="No members" description="Add teammates who already have an account." />
        ) : (
          <ul className="divide-y divide-border">
            {members.data.map((m) => (
              <MemberRow
                key={m.id}
                member={m}
                workspace={workspace}
                isSelf={m.userId === me?.id}
                isSoleOwner={m.role === 'owner' && members.data.filter((x) => x.role === 'owner').length === 1}
              />
            ))}
          </ul>
        )}
      </CardContent>
      {manage && <AddMemberDialog open={inviteOpen} onOpenChange={setInviteOpen} workspace={workspace} />}
    </Card>
  );
}

function MemberRow({ member, workspace, isSelf, isSoleOwner }: { member: Member; workspace: WorkspaceSummary; isSelf: boolean; isSoleOwner: boolean }) {
  const router = useRouter();
  const update = useUpdateMember(workspace.id);
  const remove = useRemoveMember(workspace.id);
  const setCurrent = useWorkspaceStore((s) => s.setCurrentWorkspace);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const canEdit = can(workspace.role, 'members:manage') && canManageRole(workspace.role, member.role);
  const assignable = ROLES.filter((r) => canManageRole(workspace.role, r));

  const changeRole = (role: Role) =>
    update.mutate(
      { memberId: member.id, role },
      { onSuccess: () => toast.success(`${member.name} is now ${role}`), onError: (e) => toast.error(e.message) },
    );

  const doRemove = () =>
    remove.mutate(member.id, {
      onSuccess: () => {
        setConfirmOpen(false);
        if (isSelf) {
          toast.success(`You left ${workspace.name}`);
          setCurrent(null);
          router.replace('/dashboard');
        } else {
          toast.success(`${member.name} removed`);
        }
      },
      onError: (e) => toast.error(e.message),
    });

  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3">
      <span className="grid size-8 place-items-center rounded-full border border-border-strong bg-surface-2 text-[11px] font-semibold">
        {initials(member.name)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium">
          {member.name} {isSelf && <span className="text-muted">(you)</span>}
        </p>
        <p className="truncate text-xs text-muted">{member.email}</p>
      </div>
      {canEdit && !isSelf ? (
        <Select
          aria-label={`Role for ${member.name}`}
          value={member.role}
          onChange={(e) => changeRole(e.target.value as Role)}
          disabled={update.isPending}
          className="h-8 capitalize"
        >
          {assignable.map((r) => (
            <option key={r} value={r} className="capitalize">
              {r}
            </option>
          ))}
        </Select>
      ) : (
        <Badge tone={ROLE_TONE[member.role]} className="capitalize">
          {member.role}
        </Badge>
      )}
      {(isSelf || canEdit) && !isSoleOwner && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={isSelf ? 'Leave workspace' : `Remove ${member.name}`}
          onClick={() => setConfirmOpen(true)}
        >
          {isSelf ? <LogOut /> : <Trash2 />}
        </Button>
      )}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent
          title={isSelf ? `Leave ${workspace.name}?` : `Remove ${member.name}?`}
          description={isSelf ? 'You will lose access until someone adds you again.' : 'They will immediately lose access to this workspace.'}
        >
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={doRemove} loading={remove.isPending}>
              {isSelf ? 'Leave' : 'Remove'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function AddMemberDialog({ open, onOpenChange, workspace }: { open: boolean; onOpenChange: (o: boolean) => void; workspace: WorkspaceSummary }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('developer');
  const [error, setError] = useState<string>();
  const add = useAddMember(workspace.id);
  const assignable = ROLES.filter((r) => canManageRole(workspace.role, r));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email');
    setError(undefined);
    add.mutate(
      { email: email.trim(), role },
      {
        onSuccess: (m) => {
          toast.success(`${m.name} added as ${m.role}`);
          setEmail('');
          onOpenChange(false);
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Add member" description="The person must already have an AgentReliability account.">
        <form method="post" onSubmit={submit} className="space-y-4" noValidate>
          <Field id="member-email" label="Email" error={error}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@company.com" autoFocus />
          </Field>
          <div className="space-y-1.5">
            <label htmlFor="member-role" className="text-[13px] font-medium">
              Role
            </label>
            <Select id="member-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className="w-full capitalize">
              {assignable.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={add.isPending}>
              Add member
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AuditCard({ workspace }: { workspace: WorkspaceSummary }) {
  const audit = useAuditLogs(workspace.id, true);
  const items = audit.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="size-4 text-muted" aria-hidden /> Audit log
        </CardTitle>
        <CardDescription>Security-relevant actions in this workspace. Retained per the server retention policy.</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {audit.isLoading ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </div>
        ) : audit.error ? (
          <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState icon={History} title="No activity yet" description="Actions like adding members appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="px-5 py-2 font-medium">Actor</th>
                  <th className="px-5 py-2 font-medium">Action</th>
                  <th className="px-5 py-2 font-medium">IP</th>
                  <th className="px-5 py-2 text-right font-medium">When</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-5 py-2.5 font-medium">{e.actorId?.name ?? 'System'}</td>
                    <td className="px-5 py-2.5 text-muted">{auditLabel(e.action, e.metadata)}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 font-mono text-xs text-subtle">{e.ip ?? '—'}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 text-right font-mono text-xs text-subtle">
                      <time dateTime={e.createdAt} title={new Date(e.createdAt).toLocaleString()}>
                        {formatRelative(e.createdAt)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      {audit.hasNextPage && (
        <CardFooter className="justify-center">
          <Button variant="ghost" size="sm" onClick={() => void audit.fetchNextPage()} loading={audit.isFetchingNextPage}>
            Load more
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}

function DangerCard({ workspace }: { workspace: WorkspaceSummary }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState('');
  const del = useDeleteWorkspace(workspace.id);
  const setCurrent = useWorkspaceStore((s) => s.setCurrentWorkspace);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    del.mutate(confirm, {
      onSuccess: () => {
        toast.success(`${workspace.name} deleted`);
        setCurrent(null);
        setOpen(false);
        router.replace('/dashboard');
      },
      onError: (err) => toast.error(err.message),
    });
  };

  return (
    <Card className="border-danger/25">
      <CardHeader>
        <CardTitle className="text-danger">Danger zone</CardTitle>
        <CardDescription>Deleting a workspace removes access for every member.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted">Only owners can delete a workspace.</p>
        <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
          <Trash2 /> Delete workspace
        </Button>
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Delete workspace" description={`Type “${workspace.name}” to confirm.`}>
          <form method="post" onSubmit={submit} className="space-y-4">
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Workspace name confirmation" autoFocus />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" disabled={confirm !== workspace.name} loading={del.isPending}>
                Delete workspace
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
