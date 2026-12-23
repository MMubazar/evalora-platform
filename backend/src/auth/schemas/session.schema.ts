import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { applyJsonHygiene } from '../../database/plugins';

/**
 * One document per issued refresh token. Tokens in the same login share a `familyId`; rotation
 * revokes the old token and records its successor. Presenting a revoked token revokes the family.
 */
@Schema({ timestamps: true, collection: 'sessions' })
export class Session {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  familyId: string;

  @Prop({ required: true, select: false })
  tokenHash: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  @Prop({ type: String, default: null })
  revokedReason: 'rotated' | 'logout' | 'reuse_detected' | 'password_changed' | 'user_revoked' | null;

  @Prop({ type: String, default: null, maxlength: 64 })
  ip: string | null;

  @Prop({ type: String, default: null, maxlength: 512 })
  userAgent: string | null;

  createdAt: Date;
  updatedAt: Date;
}

export type SessionDocument = HydratedDocument<Session>;
export const SessionSchema = SchemaFactory.createForClass(Session);
SessionSchema.index({ tokenHash: 1 }, { unique: true });
SessionSchema.index({ userId: 1, revokedAt: 1 });
SessionSchema.index({ familyId: 1 });
// Retention: expired refresh tokens are removed automatically.
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
applyJsonHygiene(SessionSchema, ['tokenHash']);
