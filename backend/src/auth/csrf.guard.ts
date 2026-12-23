import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.service';

export const CSRF_HEADER = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'agentreliability';

/**
 * Cookie-authenticated endpoints (refresh, logout) need CSRF protection beyond SameSite:
 * require a custom header (forces a CORS preflight for cross-origin callers) and, when the
 * browser sends an Origin, require it to be allowlisted.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly config: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (req.headers[CSRF_HEADER] !== CSRF_HEADER_VALUE) {
      throw new ForbiddenException('Missing CSRF header');
    }
    const origin = req.headers.origin;
    if (typeof origin === 'string' && !this.config.get('CORS_ORIGINS').includes(origin)) {
      throw new ForbiddenException('Origin not allowed');
    }
    return true;
  }
}
