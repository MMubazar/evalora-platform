'use client';

import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Laptop, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Page } from '@/components/layout/page';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/field';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { PasswordMeter } from '@/components/ui/password-meter';
import { useAuthStore } from '@/lib/auth-store';
import { useChangePassword, useRevokeOtherSessions, useRevokeSession, useSessions, useUpdateProfile } from '@/lib/queries';
import { nameSchema, passwordSchema } from '@/lib/validation';
import { formatRelative } from '@/lib/utils';

export function AccountSettingsView() {
  return (
    <Page title="Account settings" description="Your profile, password and signed-in devices.">
      <div className="space-y-6">
        <ProfileCard />
        <PasswordCard />
        <SessionsCard />
      </div>
    </Page>
  );
}

function ProfileCard() {
  const user = useAuthStore((s) => s.user);
  const [name, setName] = useState(user?.name ?? '');
  const [error, setError] = useState<string>();
  const update = useUpdateProfile();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = nameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    update.mutate(parsed.data, { onSuccess: () => toast.success('Profile updated'), onError: (err) => setError(err.message) });
  };

  return (
    <Card>
      <form method="post" onSubmit={submit} noValidate>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field id="profile-name" label="Name" error={error}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium">Email</p>
            <p className="flex h-9 items-center rounded-lg border border-border bg-surface-2 px-3 text-[13px] text-muted">{user?.email}</p>
          </div>
        </CardContent>
        <CardFooter>
          <Button type="submit" size="sm" loading={update.isPending} disabled={name.trim() === user?.name}>
            Save
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

const pwSchema = z
  .object({ currentPassword: z.string().min(1, 'Required'), newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Passwords do not match' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'Must differ from current password' });
type PwValues = z.infer<typeof pwSchema>;

function PasswordCard() {
  const change = useChangePassword();
  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    formState: { errors },
  } = useForm<PwValues>({ resolver: zodResolver(pwSchema) });
  const newPassword = useWatch({ control, name: 'newPassword' });

  const onSubmit = (v: PwValues) =>
    change.mutate(
      { currentPassword: v.currentPassword, newPassword: v.newPassword },
      {
        onSuccess: () => {
          reset();
          toast.success('Password changed. Other devices were signed out.');
        },
        onError: (err) => setError('currentPassword', { message: err.message }),
      },
    );

  return (
    <Card>
      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Changing your password signs out every other device.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Field id="pw-current" label="Current password" error={errors.currentPassword?.message}>
            <Input type="password" autoComplete="current-password" {...register('currentPassword')} />
          </Field>
          <div className="space-y-2">
            <Field id="pw-new" label="New password" error={errors.newPassword?.message}>
              <Input type="password" autoComplete="new-password" {...register('newPassword')} />
            </Field>
            <PasswordMeter value={newPassword ?? ''} />
          </div>
          <Field id="pw-confirm" label="Confirm new password" error={errors.confirm?.message}>
            <Input type="password" autoComplete="new-password" {...register('confirm')} />
          </Field>
        </CardContent>
        <CardFooter>
          <Button type="submit" size="sm" loading={change.isPending}>
            Change password
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

function describeAgent(ua: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl|node|axios/i.test(ua) ? 'API client' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

function SessionsCard() {
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const revokeOthers = useRevokeOtherSessions();
  const others = sessions.data?.filter((s) => !s.current).length ?? 0;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4">
        <div>
          <CardTitle>Active sessions</CardTitle>
          <CardDescription>Revoking a session signs that device out immediately.</CardDescription>
        </div>
        {others > 0 && (
          <Button
            variant="secondary"
            size="sm"
            loading={revokeOthers.isPending}
            onClick={() =>
              revokeOthers.mutate(undefined, { onSuccess: () => toast.success('Signed out of other sessions'), onError: (e) => toast.error(e.message) })
            }
          >
            Sign out others
          </Button>
        )}
      </CardHeader>
      <CardContent className="p-0">
        {sessions.isLoading ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-10 w-full" />
          </div>
        ) : sessions.error ? (
          <ErrorState error={sessions.error} onRetry={() => void sessions.refetch()} />
        ) : !sessions.data?.length ? (
          <EmptyState icon={ShieldCheck} title="No active sessions" description="Sessions appear here after you sign in." />
        ) : (
          <ul className="divide-y divide-border">
            {sessions.data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Laptop className="size-4 text-muted" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[13px] font-medium">
                    {describeAgent(s.userAgent)}
                    {s.current && <Badge tone="success">This device</Badge>}
                  </p>
                  <p className="font-mono text-[11px] text-subtle">
                    {s.ip ?? 'unknown ip'} · signed in {formatRelative(s.createdAt)} · active {formatRelative(s.lastActiveAt)}
                  </p>
                </div>
                {!s.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={revoke.isPending && revoke.variables === s.id}
                    onClick={() => revoke.mutate(s.id, { onSuccess: () => toast.success('Session revoked'), onError: (e) => toast.error(e.message) })}
                  >
                    Revoke
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
