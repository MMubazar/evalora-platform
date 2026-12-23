import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { applyJsonHygiene, softDeletePlugin } from '../../database/plugins';

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, lowercase: true, trim: true, maxlength: 254 })
  email: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ default: 0, select: false })
  failedLoginCount: number;

  @Prop({ type: Date, default: null, select: false })
  lockedUntil: Date | null;

  @Prop({ type: Date, default: null })
  lastLoginAt: Date | null;

  /** Bumped on password change; access tokens carrying an older value are rejected. */
  @Prop({ default: 0 })
  tokenVersion: number;

  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.plugin(softDeletePlugin);
UserSchema.index({ email: 1 }, { unique: true });
applyJsonHygiene(UserSchema, ['passwordHash', 'failedLoginCount', 'lockedUntil', 'tokenVersion', 'deletedAt']);
