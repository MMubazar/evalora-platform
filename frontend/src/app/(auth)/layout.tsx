import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { PipelineVisual } from '@/components/landing/pipeline-visual';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <Link href="/" className="w-fit" aria-label="AgentReliability home">
          <Logo />
        </Link>
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</main>
        <p className="text-xs text-subtle">Access tokens stay in memory. Sessions are revocable from Account settings.</p>
      </div>
      <aside className="relative hidden overflow-hidden border-l border-border bg-surface lg:flex lg:flex-col lg:justify-center">
        <div className="bg-grid absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="ambient-glow absolute inset-0" />
        <div className="relative px-12">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">Evaluation pipeline</p>
          <h2 className="mt-3 max-w-md text-2xl font-semibold tracking-tight">
            Every run is reproducible: pinned agent version, pinned dataset, recorded graders.
          </h2>
          <div className="mt-10">
            <PipelineVisual />
          </div>
        </div>
      </aside>
    </div>
  );
}
