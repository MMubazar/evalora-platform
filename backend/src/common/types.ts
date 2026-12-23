import type { Role } from '../workspaces/roles';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  /** Refresh-token family of the session that minted the access token. */
  sessionFamilyId: string;
}

export interface WorkspaceContext {
  id: string;
  role: Role;
  memberId: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
    workspace?: WorkspaceContext;
  }
}
