import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ConnectionStates, type Connection } from 'mongoose';
import type Redis from 'ioredis';
import { Public } from '../common/decorators';
import { REDIS } from '../redis/redis.module';
import { AppConfigService } from '../config/app-config.service';

@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly mongo: Connection,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly config: AppConfigService,
  ) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /** Readiness: dependencies reachable. Reports status only, never connection strings. */
  @Get('ready')
  async ready() {
    const mongo = this.mongo.readyState === ConnectionStates.connected && (await this.mongo.db?.admin().ping().then(() => true).catch(() => false));
    const redis = this.config.get('RATE_LIMIT_MEMORY')
      ? 'skipped'
      : await this.redis.ping().then((r) => r === 'PONG').catch(() => false);
    const checks = { mongo: mongo ? 'up' : 'down', redis: redis === 'skipped' ? 'skipped' : redis ? 'up' : 'down' };
    if (checks.mongo === 'down' || checks.redis === 'down') throw new ServiceUnavailableException({ status: 'degraded', checks });
    return { status: 'ok', checks };
  }
}
