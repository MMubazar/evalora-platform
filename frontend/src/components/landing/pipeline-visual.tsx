'use client';

import { motion } from 'framer-motion';
import { Bot, Braces, Database, FileCheck2, Gauge, Wrench } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Node {
  id: string;
  label: string;
  sub: string;
  icon: LucideIcon;
  x: number;
  y: number;
  tone: 'primary' | 'indigo' | 'cyan';
}

const NODES: Node[] = [
  { id: 'dataset', label: 'Dataset', sub: 'test cases', icon: Database, x: 20, y: 120, tone: 'indigo' },
  { id: 'agent', label: 'Agent', sub: 'pinned version', icon: Bot, x: 196, y: 120, tone: 'primary' },
  { id: 'llm', label: 'LLM', sub: 'model call', icon: Braces, x: 372, y: 40, tone: 'indigo' },
  { id: 'tool', label: 'MCP tool', sub: 'sandboxed', icon: Wrench, x: 372, y: 200, tone: 'cyan' },
  { id: 'grader', label: 'Graders', sub: 'rules + judge', icon: Gauge, x: 548, y: 120, tone: 'primary' },
  { id: 'report', label: 'Report', sub: 'per-metric', icon: FileCheck2, x: 724, y: 120, tone: 'cyan' },
];

const EDGES: [string, string][] = [
  ['dataset', 'agent'],
  ['agent', 'llm'],
  ['agent', 'tool'],
  ['llm', 'grader'],
  ['tool', 'grader'],
  ['grader', 'report'],
];

const W = 136;
const H = 52;
const COLORS = { primary: 'var(--primary)', indigo: 'var(--indigo)', cyan: 'var(--cyan)' };

/** Illustrative diagram of how an evaluation run flows — not live data. */
export function PipelineVisual() {
  const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
  return (
    <figure className="relative w-full" aria-label="Diagram: dataset to agent, LLM and MCP tools, graded into a report">
      <svg viewBox="0 0 880 292" className="w-full">
        {EDGES.map(([a, b], i) => {
          const s = byId[a];
          const t = byId[b];
          const x1 = s.x + W;
          const y1 = s.y + H / 2;
          const x2 = t.x;
          const y2 = t.y + H / 2;
          const mx = (x1 + x2) / 2;
          const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
          return (
            <g key={`${a}-${b}`}>
              <path d={d} fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />
              <motion.path
                d={d}
                fill="none"
                stroke={COLORS[t.tone]}
                strokeWidth="1.5"
                strokeDasharray="4 8"
                className="animate-flow"
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.9 }}
                transition={{ delay: 0.3 + i * 0.12 }}
              />
            </g>
          );
        })}
        {NODES.map((n, i) => (
          <motion.g
            key={n.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08, duration: 0.35, ease: 'easeOut' }}
          >
            <rect x={n.x} y={n.y} width={W} height={H} rx="12" fill="var(--surface)" stroke="var(--border-strong)" />
            <rect x={n.x} y={n.y} width="3" height={H} rx="1.5" fill={COLORS[n.tone]} opacity="0.9" />
            <foreignObject x={n.x + 12} y={n.y + 8} width={W - 20} height={H - 16}>
              <div className="flex h-full items-center gap-2">
                <n.icon className="size-4 shrink-0" style={{ color: COLORS[n.tone] }} aria-hidden />
                <div className="leading-tight">
                  <div className="text-[12px] font-semibold text-foreground">{n.label}</div>
                  <div className="font-mono text-[10px] text-muted">{n.sub}</div>
                </div>
              </div>
            </foreignObject>
          </motion.g>
        ))}
      </svg>
    </figure>
  );
}
