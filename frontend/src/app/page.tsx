import Link from 'next/link';
import { Activity, FlaskConical, GitCompareArrows, ServerCog, ShieldCheck, Wrench } from 'lucide-react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { PipelineVisual } from '@/components/landing/pipeline-visual';

const FEATURES = [
  { icon: FlaskConical, title: 'Dataset-driven evaluation', body: 'Run versioned test suites against pinned agent versions. Every metric records its grader, threshold and evidence.' },
  { icon: Wrench, title: 'Tool-call correctness', body: 'Score tool selection, arguments, execution and ordering — not just the final answer.' },
  { icon: ServerCog, title: 'Real MCP integration', body: 'Connect Model Context Protocol servers through the official SDK with allowlists, timeouts and approvals.' },
  { icon: Activity, title: 'Execution traces', body: 'Inspect every model request, tool call, retry and token as a parent-child span timeline.' },
  { icon: GitCompareArrows, title: 'Regression gates', body: 'Compare against baselines and fail CI when reliability drops below your thresholds.' },
  { icon: ShieldCheck, title: 'Secure by default', body: 'Encrypted credentials, workspace isolation, RBAC, audit logs and redaction everywhere.' },
];

export default function Home() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="bg-grid absolute inset-0 opacity-50 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" aria-hidden />
      <div className="ambient-glow absolute inset-x-0 top-0 h-[600px]" aria-hidden />

      <header className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/register">Get started</Link>
          </Button>
        </nav>
      </header>

      <main className="relative">
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-16 text-center md:px-6 md:pt-24">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-border-strong bg-surface/70 px-3 py-1 font-mono text-[11px] text-muted backdrop-blur">
            <span className="size-1.5 rounded-full bg-cyan animate-pulse-soft" /> Agent reliability engineering
          </p>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold tracking-tight md:text-6xl">
            <span className="text-gradient">Measure your agents</span> before your users do.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted md:text-lg">
            Test, evaluate, benchmark and trace AI agents with measurable results — tool calls, hallucinations, latency and cost included.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/register">Create a workspace</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/login">Sign in</Link>
            </Button>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 md:px-6" aria-label="How an evaluation run flows">
          <div className="rounded-2xl border border-border-strong bg-surface/60 p-4 shadow-2xl backdrop-blur md:p-8">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-subtle">
              <span>evaluation pipeline</span>
              <span>illustration</span>
            </div>
            <PipelineVisual />
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-px overflow-hidden px-4 py-20 sm:grid-cols-2 md:px-6 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="border-t border-border p-6">
              <f.icon className="size-5 text-primary" aria-hidden />
              <h2 className="mt-4 text-[15px] font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="relative border-t border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 text-xs text-subtle md:px-6">
          <span>AgentReliability — engineering trust into AI agents.</span>
          <span className="font-mono">v0.1</span>
        </div>
      </footer>
    </div>
  );
}
