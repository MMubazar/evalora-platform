import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { ClientMeta, type ClientMetaInfo, CurrentUser, Public } from '../common/decorators';
import type { AuthUser } from '../common/types';
import { UsersService, toPublicUser } from '../users/users.service';
import { AuthService, type AuthResult } from './auth.service';
import { CsrfGuard, CSRF_HEADER, CSRF_HEADER_VALUE } from './csrf.guard';
import { ChangePasswordDto, LoginDto, RegisterDto, UpdateProfileDto } from './dto/auth.dto';
import type { IssuedTokens } from './token.service';

export const REFRESH_COOKIE = 'ar_rt';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

// Resolved per request so the validated env value (AUTH_RATE_LIMIT_PER_MINUTE) applies.
const authLimit = () => Number(process.env.AUTH_RATE_LIMIT_PER_MINUTE ?? 10);
const AUTH_THROTTLE = { default: { limit: authLimit, ttl: 60_000 } };

abstract class CookieAware {
  constructor(protected readonly config: AppConfigService) {}

  protected cookieOptions(expires?: Date): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('COOKIE_SECURE'),
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
      ...(expires ? { expires } : {}),
    };
  }

  protected setRefreshCookie(res: Response, tokens: IssuedTokens): void {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, this.cookieOptions(tokens.refreshTokenExpiresAt));
  }

  /** Refresh token goes only into the httpOnly cookie, never into the JSON body. */
  protected toResponse(result: AuthResult) {
    return { user: result.user, accessToken: result.tokens.accessToken, expiresIn: result.tokens.accessTokenExpiresIn };
  }
}

@ApiTags('auth')
@Controller('auth')
export class AuthController extends CookieAware {
  constructor(
    private readonly auth: AuthService,
    config: AppConfigService,
  ) {
    super(config);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('register')
  async register(@Body() dto: RegisterDto, @ClientMeta() meta: ClientMetaInfo, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.register(dto, meta);
    this.setRefreshCookie(res, result.tokens);
    return this.toResponse(result);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @ClientMeta() meta: ClientMetaInfo, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(dto, meta);
    this.setRefreshCookie(res, result.tokens);
    return this.toResponse(result);
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiHeader({ name: CSRF_HEADER, required: true, example: CSRF_HEADER_VALUE })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @ClientMeta() meta: ClientMetaInfo, @Res({ passthrough: true }) res: Response) {
    const token = readRefreshCookie(req);
    if (!token) {
      res.status(401);
      return { statusCode: 401, error: 'Unauthorized', message: 'No session' };
    }
    try {
      const result = await this.auth.refresh(token, meta);
      this.setRefreshCookie(res, result.tokens);
      return this.toResponse(result);
    } catch (err) {
      // Don't clear the cookie on a benign race; the winning request already set a fresh one.
      if (!(err instanceof Error && err.name === 'RefreshRaceException')) res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
      throw err;
    }
  }

  @Public()
  @UseGuards(CsrfGuard)
  @ApiHeader({ name: CSRF_HEADER, required: true, example: CSRF_HEADER_VALUE })
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @ClientMeta() meta: ClientMetaInfo, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readRefreshCookie(req), meta);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }
}

@ApiTags('account')
@ApiBearerAuth()
@Controller('users/me')
export class AccountController extends CookieAware {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    config: AppConfigService,
  ) {
    super(config);
  }

  @Get()
  async me(@CurrentUser() user: AuthUser) {
    return toPublicUser(await this.users.getById(user.id));
  }

  @Patch()
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return toPublicUser(await this.users.updateProfile(user.id, { name: dto.name }));
  }

  @Post('password')
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @ClientMeta() meta: ClientMetaInfo,
    @Res({ passthrough: true }) res: Response,
  ) {
    const tokens = await this.auth.changePassword(user, dto.currentPassword, dto.newPassword, meta);
    this.setRefreshCookie(res, tokens);
    return { accessToken: tokens.accessToken, expiresIn: tokens.accessTokenExpiresIn };
  }

  @Get('sessions')
  sessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user);
  }

  @Delete('sessions/:sessionId')
  @HttpCode(204)
  async revokeSession(@CurrentUser() user: AuthUser, @Param('sessionId') sessionId: string, @ClientMeta() meta: ClientMetaInfo) {
    if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new NotFoundException('Session not found');
    if (!(await this.auth.revokeSession(user, sessionId, meta))) throw new NotFoundException('Session not found');
  }

  @Post('sessions/revoke-others')
  @HttpCode(204)
  async revokeOthers(@CurrentUser() user: AuthUser, @ClientMeta() meta: ClientMetaInfo) {
    await this.auth.revokeOtherSessions(user, meta);
  }
}

function readRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 && value.length < 256 ? value : undefined;
}
