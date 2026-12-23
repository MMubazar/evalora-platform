import {
  Activity,
  BarChart3,
  Bot,
  Database,
  FlaskConical,
  GitCompareArrows,
  KeyRound,
  LayoutDashboard,
  Plug,
  ServerCog,
  Settings2,
  ShieldAlert,
  Trophy,
  UserRound,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Set for modules not yet built; rendered as disabled with the phase that delivers them. */
  phase?: number;
}

export const NAV: { section: string; items: NavItem[] }[] = [
  { section: 'Overview', items: [{ label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }] },
  {
    section: 'Build',
    items: [
      { label: 'Agents', href: '/agents', icon: Bot, phase: 2 },
      { label: 'Providers', href: '/providers', icon: Plug, phase: 2 },
      { label: 'MCP Servers', href: '/mcp-servers', icon: ServerCog, phase: 4 },
      { label: 'Datasets', href: '/datasets', icon: Database, phase: 3 },
    ],
  },
  {
    section: 'Evaluate',
    items: [
      { label: 'Evaluations', href: '/evaluations', icon: FlaskConical, phase: 3 },
      { label: 'Benchmarks', href: '/benchmarks', icon: Trophy, phase: 5 },
      { label: 'Regression', href: '/regression', icon: GitCompareArrows, phase: 5 },
    ],
  },
  {
    section: 'Observe',
    items: [
      { label: 'Traces', href: '/traces', icon: Activity, phase: 4 },
      { label: 'Failures', href: '/failures', icon: ShieldAlert, phase: 5 },
      { label: 'Analytics', href: '/analytics', icon: BarChart3, phase: 6 },
    ],
  },
  {
    section: 'Settings',
    items: [
      { label: 'Workspace', href: '/workspace/settings', icon: Settings2 },
      { label: 'API Keys', href: '/api-keys', icon: KeyRound, phase: 5 },
      { label: 'Account', href: '/settings', icon: UserRound },
    ],
  },
];
