const LABELS: Record<string, string> = {
  'workspace.created': 'created the workspace',
  'workspace.renamed': 'renamed the workspace',
  'workspace.deleted': 'deleted the workspace',
  'member.added': 'added a member',
  'member.removed': 'removed a member',
  'member.left': 'left the workspace',
  'member.role_changed': 'changed a member role',
};

export function auditLabel(action: string, metadata: Record<string, unknown>): string {
  const base = LABELS[action] ?? action;
  if (action === 'member.role_changed' && typeof metadata.from === 'string' && typeof metadata.to === 'string') {
    return `${base} (${metadata.from} → ${metadata.to})`;
  }
  if (action === 'member.added' && typeof metadata.role === 'string') return `${base} as ${metadata.role}`;
  if (action === 'workspace.renamed' && typeof metadata.name === 'string') return `${base} to “${metadata.name}”`;
  return base;
}
