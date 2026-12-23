import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { applyJsonHygiene } from '../../database/plugins';

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'auditlogs' })
export class AuditLog {
  @Prop({ type: Types.ObjectId, ref: 'Workspace', default: null })
  workspaceId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  actorId: Types.ObjectId | null;

  @Prop({ required: true, maxlength: 64 })
  action: string;

  @Prop({ type: String, default: null, maxlength: 64 })
  targetType: string | null;

  @Prop({ type: String, default: null, maxlength: 64 })
  targetId: string | null;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, unknown>;

  @Prop({ type: String, default: null, maxlength: 64 })
  ip: string | null;

  createdAt: Date;
}

export type AuditLogDocument = HydratedDocument<AuditLog>;
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ workspaceId: 1, createdAt: -1 });
AuditLogSchema.index({ actorId: 1, createdAt: -1 });
// TTL index is created by AuditLogsService using the configured retention.
applyJsonHygiene(AuditLogSchema);
