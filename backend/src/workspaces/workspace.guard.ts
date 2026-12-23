import { CanActivate, ExecutionContext, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PERMISSION_KEY } from '../common/decorators';
import { WorkspacesService } from './workspaces.service';
import { hasPermission, type Permission } from './roles';

/**
 * Resolves `:workspaceId` to the caller's membership and enforces the declared permission.
 * Non-members get 404 (not 403) so workspace ids can't be probed for existence.
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    if (!req.user) throw new UnauthorizedException();
    const workspaceId = req.params.workspaceId;
    if (typeof workspaceId !== 'string' || !/^[a-f0-9]{24}$/i.test(workspaceId)) {
      throw new NotFoundException('Workspace not found');
    }
    const membership = await this.workspaces.resolveMembership(workspaceId, req.user.id);
    if (!membership) throw new NotFoundException('Workspace not found');

    const permission = this.reflector.getAllAndOverride<Permission | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    // Fail closed: every workspace route must declare what it needs.
    if (!permission) throw new ForbiddenException('Route is missing a permission declaration');
    if (!hasPermission(membership.role, permission)) {
      throw new ForbiddenException('Your role does not allow this action');
    }
    req.workspace = membership;
    return true;
  }
}
