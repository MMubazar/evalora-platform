import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, trusted } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { AppConfigService } from '../config/app-config.service';
import { generateToken, hashToken } from '../common/crypto/tokens';
import { Session } from './schemas/session.schema';
import type { ClientMetaInfo } from '../common/decorators';

export interface AccessTokenPayload {
  sub: string;
  /** user.tokenVersion at issue time */
  tv: number;
  /** refresh-token family id */
  sid: string;
}

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  familyId: string;
}

/** Concurrent refreshes from multiple tabs within this window are not treated as theft. */
const ROTATION_GRACE_MS = 15_000;

export class RefreshRaceException extends HttpException {
  constructor() {
    super({ statusCode: 409, error: 'Conflict', message: 'Refresh already in progress', code: 'REFRESH_RACE' }, HttpStatus.CONFLICT);
    this.name = 'RefreshRaceException';
  }
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    @InjectModel(Session.name) private readonly sessions: Model<Session>,
  ) {}

  signAccessToken(payload: AccessTokenPayload): string {
    return this.jwt.sign(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS'),
      issuer: this.config.get('JWT_ISSUER'),
      audience: this.config.get('JWT_AUDIENCE'),
      algorithm: 'HS256',
    });
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const p = this.jwt.verify<AccessTokenPayload & { exp: number }>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
        issuer: this.config.get('JWT_ISSUER'),
        audience: this.config.get('JWT_AUDIENCE'),
        algorithms: ['HS256'],
      });
      if (typeof p.sub !== 'string' || typeof p.tv !== 'number' || typeof p.sid !== 'string') {
        throw new Error('malformed');
      }
      return { sub: p.sub, tv: p.tv, sid: p.sid };
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.config.get('REFRESH_TOKEN_TTL_DAYS') * 86_400_000);
  }

  private async createSession(userId: string, familyId: string, meta: ClientMetaInfo, expiresAt: Date): Promise<string> {
    const refreshToken = generateToken(48);
    await this.sessions.create({
      userId: new Types.ObjectId(userId),
      familyId,
      tokenHash: hashToken(refreshToken),
      expiresAt,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return refreshToken;
  }

  async issueForLogin(userId: string, tokenVersion: number, meta: ClientMetaInfo): Promise<IssuedTokens> {
    const familyId = randomUUID();
    const refreshTokenExpiresAt = this.refreshExpiry();
    const refreshToken = await this.createSession(userId, familyId, meta, refreshTokenExpiresAt);
    return {
      accessToken: this.signAccessToken({ sub: userId, tv: tokenVersion, sid: familyId }),
      accessTokenExpiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS'),
      refreshToken,
      refreshTokenExpiresAt,
      familyId,
    };
  }

  /**
   * Atomically consume a refresh token and mint its successor in the same family.
   * Reuse of an already-rotated token (outside the grace window) revokes the whole family.
   */
  async rotate(
    presented: string,
    meta: ClientMetaInfo,
    loadUserVersion: (userId: string) => Promise<number | null>,
  ): Promise<IssuedTokens & { userId: string }> {
    const tokenHash = hashToken(presented);
    const now = new Date(Date.now());
    const consumed = await this.sessions
      .findOneAndUpdate(
        { tokenHash, revokedAt: null, expiresAt: trusted({ $gt: now }) },
        { $set: { revokedAt: now, revokedReason: 'rotated' } },
        { new: false },
      )
      .exec();

    if (!consumed) {
      const existing = await this.sessions.findOne({ tokenHash }).exec();
      if (existing?.revokedReason === 'rotated' && existing.revokedAt) {
        if (now.getTime() - existing.revokedAt.getTime() < ROTATION_GRACE_MS) throw new RefreshRaceException();
        await this.revokeFamily(existing.familyId, 'reuse_detected');
        throw new UnauthorizedException({ message: 'Session invalidated', code: 'REFRESH_REUSE' });
      }
      throw new UnauthorizedException('Invalid or expired session');
    }

    const userId = String(consumed.userId);
    const tokenVersion = await loadUserVersion(userId);
    if (tokenVersion === null) {
      await this.revokeFamily(consumed.familyId, 'user_revoked');
      throw new UnauthorizedException('Invalid or expired session');
    }
    // Keep the family's original absolute lifetime: rotation never extends a session indefinitely.
    const refreshToken = await this.createSession(userId, consumed.familyId, meta, consumed.expiresAt);
    return {
      userId,
      accessToken: this.signAccessToken({ sub: userId, tv: tokenVersion, sid: consumed.familyId }),
      accessTokenExpiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS'),
      refreshToken,
      refreshTokenExpiresAt: consumed.expiresAt,
      familyId: consumed.familyId,
    };
  }

  /** Revokes the family of the presented token; returns its user id when found. */
  async revokeByToken(presented: string, reason: 'logout'): Promise<string | null> {
    const s = await this.sessions.findOne({ tokenHash: hashToken(presented) }).exec();
    if (!s) return null;
    await this.revokeFamily(s.familyId, reason);
    return String(s.userId);
  }

  async revokeFamily(familyId: string, reason: NonNullable<Session['revokedReason']>, userId?: string): Promise<number> {
    const filter: Record<string, unknown> = { familyId, revokedAt: null };
    if (userId) filter.userId = new Types.ObjectId(userId);
    const res = await this.sessions.updateMany(filter, { $set: { revokedAt: new Date(), revokedReason: reason } }).exec();
    return res.modifiedCount;
  }

  async revokeAllForUser(userId: string, reason: NonNullable<Session['revokedReason']>, exceptFamilyId?: string): Promise<void> {
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId), revokedAt: null };
    if (exceptFamilyId) filter.familyId = trusted({ $ne: exceptFamilyId });
    await this.sessions.updateMany(filter, { $set: { revokedAt: new Date(), revokedReason: reason } }).exec();
  }

  async isFamilyActive(familyId: string): Promise<boolean> {
    return !!(await this.sessions.exists({ familyId, revokedAt: null, expiresAt: trusted({ $gt: new Date() }) }));
  }

  /** Active sessions = one live (unrevoked) token per family. */
  async listActive(userId: string, currentFamilyId: string) {
    const live = await this.sessions
      .find({ userId: new Types.ObjectId(userId), revokedAt: null, expiresAt: trusted({ $gt: new Date() }) })
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean()
      .exec();
    // First-seen time of each family = when the user logged in on that device.
    const firstSeen = await this.sessions
      .aggregate<{ _id: string; createdAt: Date }>([
        { $match: { familyId: { $in: live.map((s) => s.familyId) } } },
        { $group: { _id: '$familyId', createdAt: { $min: '$createdAt' } } },
      ])
      .exec();
    const started = new Map(firstSeen.map((f) => [f._id, f.createdAt]));
    return live.map((s) => ({
      id: s.familyId,
      ip: s.ip,
      userAgent: s.userAgent,
      lastActiveAt: s.createdAt,
      createdAt: started.get(s.familyId) ?? s.createdAt,
      expiresAt: s.expiresAt,
      current: s.familyId === currentFamilyId,
    }));
  }
}
