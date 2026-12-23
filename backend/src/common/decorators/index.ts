import { createParamDecorator, ExecutionContext, SetMetadata, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import type { Permission } from '../../workspaces/roles';
import type { AuthUser, WorkspaceContext } from '../types';

export const IS_PUBLIC = 'isPublic';
/** Skip the global access-token guard. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSION_KEY = 'requiredPermission';
/** Require a workspace permission; must be combined with WorkspaceGuard. */
export const RequirePermission = (permission: Permission) => SetMetadata(PERMISSION_KEY, permission);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.user) throw new UnauthorizedException();
  return req.user;
});

export const CurrentWorkspace = createParamDecorator((_: unknown, ctx: ExecutionContext): WorkspaceContext => {
  const req = ctx.switchToHttp().getRequest<Request>();
  if (!req.workspace) throw new ForbiddenException('Workspace context missing');
  return req.workspace;
});

export const ClientMeta = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const ua = req.headers['user-agent'];
  return {
    ip: (req.ip ?? null)?.slice(0, 64) ?? null,
    userAgent: typeof ua === 'string' ? ua.slice(0, 512) : null,
  };
});
export interface ClientMetaInfo {
  ip: string | null;
  userAgent: string | null;
}
