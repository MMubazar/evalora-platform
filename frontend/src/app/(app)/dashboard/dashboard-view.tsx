'use client';

import Link from 'next/link';
import {
  Activity,
  AlertOctagon,
  Bot,
  CheckCircle2,
  Circle,
  Clock,
  Coins,
  FlaskConical,
  Gauge,
  History,
  Hash,
  Target,
  Users,
} from 'lucide-react';
import { Page } from '@/components/layout/page';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MetricCard } from '@/components/ui/metric-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { useCurrentWorkspace } from '@/hooks/use-current-workspace';
import { useAuditLogs, useWorkspace } from '@/lib/queries';
import { useAuthStore } from '@/lib/auth-store';
import { can } from '@/lib/permissions';
import { auditLabel } from '@/lib/audit-labels';
import { formatRelative } from '@/lib/utils';

/**
 * Evaluation metrics render as "—" until Phase 3 persists runs; nothing here is synthesized.
 */
const METRICS = [
  { label: 'Agents', icon: Bot },
  { label: 'Evaluation runs', icon: FlaskConical },
  { label: 'Avg reliability', icon: Gauge },
  { label: 'Task success', icon: Target },
  { label: 'Failed runs', icon: AlertOctagon },
  { label: 'Avg latency', icon: Clock },
  { label: 'Tokens', icon: Hash },
  { label: 'Est. spend', icon: Coins },
] as const;

export function DashboardView() {
  const user = useAuthStore((s) => s.user);
  const { workspace, isLoading, error, refetch } = useCurrentWorkspace();
  const detail = useWorkspace(workspace?.id ?? null);
  const canAudit = can(workspace?.role, 'audit:read');
  const audit = useAuditLogs(workspace?.id ?? null, canAudit);

  if (error) {
    return (
      <Page title="Dashboard">
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </Page>
    );
  }

  const members = detail.data?.counts.members;
  const steps = [
    { title: 'Create a workspace', done: !!workspace, detail: workspace?.name, available: true },
    {
      title: 'Invite your team',
      done: (members ?? 0) > 1,
      detail: members !== undefined ? `${members} member${members === 1 ? '' : 's'}` : undefined,
      available: true,
      href: '/workspace/settings#members',
    },
    { title: 'Connect an LLM provider', done: false, phase: 2 },
    { title: 'Create your first agent', done: false, phase: 2 },
    { title: 'Import an evaluation dataset', done: false, phase: 3 },
    { title: 'Run an evaluation', done: false, phase: 3 },
  ];

  return (
    <Page title="Dashboard" description={user ? `Welcome back, ${user.name.split(' ')[0]}.` : undefined}>
      <section aria-label="Reliability metrics" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {METRICS.map((m) => (
          <MetricCard key={m.label} label={m.label} icon={m.icon} value={null} emptyHint="No evaluation runs yet" />
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Get to your first evaluation</CardTitle>
            <CardDescription>Steps reflect real workspace state. Later steps unlock as their modules ship.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-3 p-5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : (
              <ol className="divide-y divide-border">
                {steps.map((s, i) => (
                  <li key={s.title} className="flex items-center gap-3 px-5 py-3">
                    {s.done ? (
                      <CheckCircle2 className="size-[18px] text-success" aria-label="Done" />
                    ) : (
                      <Circle className="size-[18px] text-subtle" aria-label="Not done" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className={s.phase ? 'text-[13px] text-muted' : 'text-[13px] font-medium'}>
                        <span className="mr-2 font-mono text-[11px] text-subtle">{String(i + 1).padStart(2, '0')}</span>
                        {s.title}
                      </p>
                      {s.detail && <p className="ml-7 text-xs text-muted">{s.detail}</p>}
                    </div>
                    {s.phase ? (
                      <Badge>Phase {s.phase}</Badge>
                    ) : s.href && !s.done ? (
                      <Button asChild variant="secondary" size="sm">
                        <Link href={s.href}>Invite</Link>
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Workspace</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-[13px]">
              <div>
                <p className="text-xs text-muted">Name</p>
                <p className="mt-0.5 truncate font-medium">{workspace?.name ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Your role</p>
                <p className="mt-0.5 font-medium capitalize">{workspace?.role ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Members</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-mono font-medium">
                  <Users className="size-3.5 text-subtle" aria-hidden />
                  {members ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Slug</p>
                <p className="mt-0.5 truncate font-mono text-xs">{workspace?.slug ?? '—'}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4 text-muted" aria-hidden /> Recent activity
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {!canAudit ? (
                <EmptyState icon={Activity} title="Activity is visible to admins" description="Owners and admins can review the workspace audit trail." />
              ) : audit.isLoading ? (
                <div className="space-y-2 p-5">
                  <Skeleton className="h-6 w-full" />
                  <Skeleton className="h-6 w-4/5" />
                </div>
              ) : audit.error ? (
                <ErrorState error={audit.error} onRetry={() => void audit.refetch()} />
              ) : (
                <ul className="divide-y divide-border">
                  {(audit.data?.pages[0]?.items ?? []).slice(0, 6).map((e) => (
                    <li key={e.id} className="flex items-baseline gap-2 px-5 py-2.5 text-[13px]">
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{e.actorId?.name ?? 'System'}</span>{' '}
                        <span className="text-muted">{auditLabel(e.action, e.metadata)}</span>
                      </span>
                      <time className="shrink-0 font-mono text-[11px] text-subtle" dateTime={e.createdAt}>
                        {formatRelative(e.createdAt)}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Page>
  );
}
