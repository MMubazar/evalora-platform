import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { UsersService, toPublicUser, type PublicUser } from '../users/users.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PasswordService } from './password.service';
import { TokenService, type IssuedTokens } from './token.service';
import type { ClientMetaInfo } from '../common/decorators';
import type { AuthUser } from '../common/types';
import type { LoginDto, RegisterDto } from './dto/auth.dto';

const INVALID_CREDENTIALS = 'Invalid email or password';

export interface AuthResult {
  user: PublicUser;
  tokens: IssuedTokens;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly workspaces: WorkspacesService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly audit: AuditLogsService,
    private readonly config: AppConfigService,
  ) {}

  async register(dto: RegisterDto, meta: ClientMetaInfo): Promise<AuthResult> {
    const violation = this.passwords.policyViolation(dto.password, dto.email);
    if (violation) throw new BadRequestException(violation);

    const user = await this.users.create({ email: dto.email, name: dto.name, passwordHash: await this.passwords.hash(dto.password) });
    const userId = String(user._id);
    await this.workspaces.create(dto.workspaceName ?? `${dto.name.split(' ')[0]}'s Workspace`, { userId, ip: meta.ip });
    await this.users.recordSuccessfulLogin(user._id);
    await this.audit.record({ action: 'auth.registered', actorId: userId, ip: meta.ip });
    return { user: toPublicUser(user), tokens: await this.tokens.issueForLogin(userId, user.tokenVersion, meta) };
  }

  async login(dto: LoginDto, meta: ClientMetaInfo): Promise<AuthResult> {
    const user = await this.users.findByEmailWithSecrets(dto.email);
    // Always run a verification so response time doesn't reveal whether the account exists.
    const valid = await this.passwords.verify(user?.passwordHash ?? null, dto.password);

    if (!user) throw new UnauthorizedException(INVALID_CREDENTIALS);
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.audit.record({ action: 'auth.login_blocked_locked', actorId: String(user._id), ip: meta.ip });
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (!valid) {
      await this.users.recordFailedLogin(user, this.config.get('AUTH_MAX_FAILED_LOGINS'), this.config.get('AUTH_LOCKOUT_MINUTES'));
      await this.audit.record({ action: 'auth.login_failed', actorId: String(user._id), ip: meta.ip });
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.users.recordSuccessfulLogin(user._id);
    await this.audit.record({ action: 'auth.login', actorId: String(user._id), ip: meta.ip });
    return { user: toPublicUser(user), tokens: await this.tokens.issueForLogin(String(user._id), user.tokenVersion, meta) };
  }

  async refresh(refreshToken: string, meta: ClientMetaInfo): Promise<AuthResult> {
    const rotated = await this.tokens.rotate(refreshToken, meta, async (userId) => {
      const u = await this.users.findById(userId);
      return u ? u.tokenVersion : null;
    });
    const user = await this.users.getById(rotated.userId);
    return { user: toPublicUser(user), tokens: rotated };
  }

  async logout(refreshToken: string | undefined, meta: ClientMetaInfo): Promise<void> {
    if (!refreshToken) return;
    const userId = await this.tokens.revokeByToken(refreshToken, 'logout');
    if (userId) await this.audit.record({ action: 'auth.logout', actorId: userId, ip: meta.ip });
  }

  /** Resolve a verified access token to a live user + session; used by the global guard. */
  async authenticateAccessToken(token: string): Promise<AuthUser> {
    const payload = this.tokens.verifyAccessToken(token);
    const [user, sessionActive] = await Promise.all([this.users.findById(payload.sub), this.tokens.isFamilyActive(payload.sid)]);
    if (!user || user.tokenVersion !== payload.tv || !sessionActive) {
      throw new UnauthorizedException('Invalid or expired access token');
    }
    return { id: String(user._id), email: user.email, name: user.name, sessionFamilyId: payload.sid };
  }

  async changePassword(actor: AuthUser, currentPassword: string, newPassword: string, meta: ClientMetaInfo): Promise<IssuedTokens> {
    const user = await this.users.findByIdWithSecrets(actor.id);
    if (!user || !(await this.passwords.verify(user.passwordHash, currentPassword))) {
      throw new BadRequestException('Current password is incorrect');
    }
    const violation = this.passwords.policyViolation(newPassword, user.email);
    if (violation) throw new BadRequestException(violation);
    if (await this.passwords.verify(user.passwordHash, newPassword)) {
      throw new BadRequestException('New password must differ from the current one');
    }
    const tokenVersion = await this.users.setPassword(actor.id, await this.passwords.hash(newPassword));
    // Sign out every device, then start a fresh session for the caller.
    await this.tokens.revokeAllForUser(actor.id, 'password_changed');
    await this.audit.record({ action: 'auth.password_changed', actorId: actor.id, ip: meta.ip });
    return this.tokens.issueForLogin(actor.id, tokenVersion, meta);
  }

  listSessions(actor: AuthUser) {
    return this.tokens.listActive(actor.id, actor.sessionFamilyId);
  }

  async revokeSession(actor: AuthUser, familyId: string, meta: ClientMetaInfo): Promise<boolean> {
    const n = await this.tokens.revokeFamily(familyId, 'user_revoked', actor.id);
    if (n > 0) await this.audit.record({ action: 'auth.session_revoked', actorId: actor.id, targetType: 'session', targetId: familyId, ip: meta.ip });
    return n > 0;
  }

  async revokeOtherSessions(actor: AuthUser, meta: ClientMetaInfo): Promise<void> {
    await this.tokens.revokeAllForUser(actor.id, 'user_revoked', actor.sessionFamilyId);
    await this.audit.record({ action: 'auth.other_sessions_revoked', actorId: actor.id, ip: meta.ip });
  }
}
