import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, trusted } from 'mongoose';
import { AppConfigService } from '../config/app-config.service';
import { redact } from '../common/utils/redact';
import type { CursorPage } from '../common/dto/pagination.dto';
import { AuditLog } from './schemas/audit-log.schema';

export interface AuditEntry {
  action: string;
  actorId?: string | null;
  workspaceId?: string | null;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

const TTL_INDEX = 'createdAt_ttl';

@Injectable()
export class AuditLogsService implements OnModuleInit {
  private readonly logger = new Logger(AuditLogsService.name);

  constructor(
    @InjectModel(AuditLog.name) private readonly model: Model<AuditLog>,
    private readonly config: AppConfigService,
  ) {}

  /** Apply the configured retention as a TTL index (updates it in place if retention changed). */
  async onModuleInit(): Promise<void> {
    const seconds = this.config.get('AUDIT_LOG_RETENTION_DAYS') * 86400;
    try {
      await this.model.collection.createIndex({ createdAt: 1 }, { name: TTL_INDEX, expireAfterSeconds: seconds });
    } catch {
      await this.model.db.db
        ?.command({ collMod: this.model.collection.name, index: { name: TTL_INDEX, expireAfterSeconds: seconds } })
        .catch((err: unknown) => this.logger.warn({ err }, 'Could not update audit log TTL'));
    }
  }

  /** Audit writes must never break the user-facing operation; failures are logged. */
  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.model.create({
        action: entry.action,
        actorId: entry.actorId ? new Types.ObjectId(entry.actorId) : null,
        workspaceId: entry.workspaceId ? new Types.ObjectId(entry.workspaceId) : null,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: (redact(entry.metadata ?? {}) as Record<string, unknown>),
        ip: entry.ip ?? null,
      });
    } catch (err) {
      this.logger.error({ err, action: entry.action }, 'Failed to write audit log');
    }
  }

  async listForWorkspace(workspaceId: string, limit: number, cursor?: string): Promise<CursorPage<Record<string, unknown>>> {
    const filter: Record<string, unknown> = { workspaceId: new Types.ObjectId(workspaceId) };
    if (cursor) filter._id = trusted({ $lt: new Types.ObjectId(cursor) });
    const docs = await this.model
      .find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .populate('actorId', 'name email')
      .exec();
    const hasMore = docs.length > limit;
    const items = docs.slice(0, limit).map((d) => d.toJSON() as Record<string, unknown>);
    return { items, nextCursor: hasMore ? String(docs[limit - 1]._id) : null };
  }
}
