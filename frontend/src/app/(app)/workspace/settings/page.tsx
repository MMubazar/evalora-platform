import type { Metadata } from 'next';
import { WorkspaceSettingsView } from './workspace-settings-view';

export const metadata: Metadata = { title: 'Workspace settings' };

export default function WorkspaceSettingsPage() {
  return <WorkspaceSettingsView />;
}
