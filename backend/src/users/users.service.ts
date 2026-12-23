import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, trusted } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema';

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export function toPublicUser(u: UserDocument): PublicUser {
  return { id: String(u._id), email: u.email, name: u.name, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt };
}

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly model: Model<User>) {}

  normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async create(input: { email: string; name: string; passwordHash: string }): Promise<UserDocument> {
    const email = this.normalizeEmail(input.email);
    // Unique index enforces this too; the early check gives a clearer error.
    if (await this.model.exists({ email }).setOptions({ withDeleted: true })) {
      throw new ConflictException('An account with this email already exists');
    }
    return this.model.create({ email, name: input.name.trim(), passwordHash: input.passwordHash });
  }

  findByEmailWithSecrets(email: string): Promise<UserDocument | null> {
    return this.model
      .findOne({ email: this.normalizeEmail(email) })
      .select('+passwordHash +failedLoginCount +lockedUntil')
      .exec();
  }

  findByEmail(email: string): Promise<UserDocument | null> {
    return this.model.findOne({ email: this.normalizeEmail(email) }).exec();
  }

  findById(id: string): Promise<UserDocument | null> {
    if (!Types.ObjectId.isValid(id)) return Promise.resolve(null);
    return this.model.findById(id).exec();
  }

  findByIdWithSecrets(id: string): Promise<UserDocument | null> {
    return this.model.findById(id).select('+passwordHash').exec();
  }

  async getById(id: string): Promise<UserDocument> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async recordFailedLogin(user: UserDocument, maxAttempts: number, lockoutMinutes: number): Promise<void> {
    const count = (user.failedLoginCount ?? 0) + 1;
    const update =
      count >= maxAttempts
        ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + lockoutMinutes * 60_000) }
        : { failedLoginCount: count };
    await this.model.updateOne({ _id: user._id }, { $set: update }).exec();
  }

  async recordSuccessfulLogin(userId: Types.ObjectId): Promise<void> {
    await this.model
      .updateOne({ _id: userId }, { $set: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } })
      .exec();
  }

  async updateProfile(id: string, patch: { name?: string }): Promise<UserDocument> {
    const user = await this.model
      .findOneAndUpdate({ _id: new Types.ObjectId(id) }, { $set: { ...(patch.name ? { name: patch.name.trim() } : {}) } }, { new: true })
      .exec();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** Sets a new hash and bumps tokenVersion, invalidating all outstanding access tokens. */
  async setPassword(id: string, passwordHash: string): Promise<number> {
    const user = await this.model
      .findOneAndUpdate({ _id: new Types.ObjectId(id) }, { $set: { passwordHash }, $inc: { tokenVersion: 1 } }, { new: true })
      .exec();
    if (!user) throw new NotFoundException('User not found');
    return user.tokenVersion;
  }

  findManyByIds(ids: Types.ObjectId[]): Promise<UserDocument[]> {
    return this.model.find({ _id: trusted({ $in: ids }) }).exec();
  }
}
