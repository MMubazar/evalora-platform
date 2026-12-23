import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, trusted } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { UsersService } from '../users/users.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Workspace, WorkspaceDocument } from './schemas/workspace.schema';
import { WorkspaceMember, WorkspaceMemberDocument } from './schemas/workspace-member.schema';
import { canManageRole, type Role } from './roles';
import type { WorkspaceContext } from '../common/types';

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: Role;
  createdAt: Date;
}

export interface MemberView {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: Date;
}

interface Actor {
  userId: string;
  ip?: string | null;
}

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectModel(Workspace.name) private readonly workspaces: Model<Workspace>,
    @InjectModel(WorkspaceMember.name) private readonly members: Model<WorkspaceMember>,
    private readonly users: UsersService,
    private readonly audit: AuditLogsService,
  ) {}

  private slugify(name: string): string {
    const base = name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return `${base || 'workspace'}-${randomBytes(3).toString('hex')}`;
  }

  async create(name: string, actor: Actor): Promise<WorkspaceSummary> {
    const ownerId = new Types.ObjectId(actor.userId);
    const workspace = await this.workspaces.create({ name: name.trim(), slug: this.slugify(name), createdBy: ownerId });
    try {
      await this.members.create({ workspaceId: workspace._id, userId: ownerId, role: 'owner', addedBy: ownerId });
    } catch (err) {
      // Compensate so we never leave an ownerless workspace behind.
      await this.workspaces.deleteOne({ _id: workspace._id });
      throw err;
    }
    await this.audit.record({
      action: 'workspace.created',
      actorId: actor.userId,
      workspaceId: String(workspace._id),
      targetType: 'workspace',
      targetId: String(workspace._id),
      ip: actor.ip,
    });
    return this.toSummary(workspace, 'owner');
  }

  /** Membership lookup used by WorkspaceGuard on every workspace-scoped request. */
  async resolveMembership(workspaceId: string, userId: string): Promise<WorkspaceContext | null> {
    if (!Types.ObjectId.isValid(workspaceId)) return null;
    const wsId = new Types.ObjectId(workspaceId);
    const [member, exists] = await Promise.all([
      this.members.findOne({ workspaceId: wsId, userId: new Types.ObjectId(userId) }).lean().exec(),
      this.workspaces.exists({ _id: wsId }),
    ]);
    if (!member || !exists) return null;
    return { id: workspaceId, role: member.role, memberId: String(member._id) };
  }

  async listForUser(userId: string): Promise<WorkspaceSummary[]> {
    const memberships = await this.members.find({ userId: new Types.ObjectId(userId) }).lean().exec();
    if (memberships.length === 0) return [];
    const roleByWs = new Map(memberships.map((m) => [String(m.workspaceId), m.role]));
    const workspaces = await this.workspaces
      .find({ _id: trusted({ $in: memberships.map((m) => m.workspaceId) }) })
      .sort({ createdAt: 1 })
      .exec();
    return workspaces.map((w) => this.toSummary(w, roleByWs.get(String(w._id)) ?? 'viewer'));
  }

  async get(ctx: WorkspaceContext): Promise<WorkspaceSummary> {
    const ws = await this.workspaces.findById(ctx.id).exec();
    if (!ws) throw new NotFoundException('Workspace not found');
    return this.toSummary(ws, ctx.role);
  }

  async rename(ctx: WorkspaceContext, name: string, actor: Actor): Promise<WorkspaceSummary> {
    const ws = await this.workspaces
      .findOneAndUpdate({ _id: new Types.ObjectId(ctx.id) }, { $set: { name: name.trim() } }, { new: true })
      .exec();
    if (!ws) throw new NotFoundException('Workspace not found');
    await this.audit.record({ action: 'workspace.renamed', actorId: actor.userId, workspaceId: ctx.id, metadata: { name }, ip: actor.ip });
    return this.toSummary(ws, ctx.role);
  }

  async softDelete(ctx: WorkspaceContext, confirmName: string, actor: Actor): Promise<void> {
    const ws = await this.workspaces.findById(ctx.id).exec();
    if (!ws) throw new NotFoundException('Workspace not found');
    if (ws.name !== confirmName) throw new BadRequestException('Confirmation name does not match');
    ws.deletedAt = new Date();
    await ws.save();
    await this.audit.record({ action: 'workspace.deleted', actorId: actor.userId, workspaceId: ctx.id, ip: actor.ip });
  }

  async listMembers(ctx: WorkspaceContext): Promise<MemberView[]> {
    // Members per workspace are bounded by team size; capped defensively.
    const members = await this.members.find({ workspaceId: new Types.ObjectId(ctx.id) }).sort({ createdAt: 1 }).limit(1000).lean().exec();
    const users = await this.users.findManyByIds(members.map((m) => m.userId));
    const byId = new Map(users.map((u) => [String(u._id), u]));
    return members.flatMap((m) => {
      const u = byId.get(String(m.userId));
      if (!u) return [];
      return [{ id: String(m._id), userId: String(m.userId), name: u.name, email: u.email, role: m.role, joinedAt: m.createdAt }];
    });
  }

  async addMember(ctx: WorkspaceContext, email: string, role: Role, actor: Actor): Promise<MemberView> {
    if (!canManageRole(ctx.role, role)) throw new ForbiddenException('You cannot grant this role');
    const user = await this.users.findByEmail(email);
    if (!user) {
      throw new NotFoundException('No registered user with this email. Ask them to create an account first.');
    }
    const wsId = new Types.ObjectId(ctx.id);
    if (await this.members.exists({ workspaceId: wsId, userId: user._id })) {
      throw new ConflictException('User is already a member of this workspace');
    }
    const member = await this.members.create({ workspaceId: wsId, userId: user._id, role, addedBy: new Types.ObjectId(actor.userId) });
    await this.audit.record({
      action: 'member.added',
      actorId: actor.userId,
      workspaceId: ctx.id,
      targetType: 'user',
      targetId: String(user._id),
      metadata: { role },
      ip: actor.ip,
    });
    return { id: String(member._id), userId: String(user._id), name: user.name, email: user.email, role, joinedAt: member.createdAt };
  }

  private async getMemberInWorkspace(ctx: WorkspaceContext, memberId: string): Promise<WorkspaceMemberDocument> {
    // Filtering by workspaceId is what prevents cross-workspace IDOR on member ids.
    const member = await this.members.findOne({ _id: new Types.ObjectId(memberId), workspaceId: new Types.ObjectId(ctx.id) }).exec();
    if (!member) throw new NotFoundException('Member not found');
    return member;
  }

  private async ownerCount(workspaceId: string): Promise<number> {
    return this.members.countDocuments({ workspaceId: new Types.ObjectId(workspaceId), role: 'owner' }).exec();
  }

  async updateMemberRole(ctx: WorkspaceContext, memberId: string, role: Role, actor: Actor): Promise<MemberView> {
    const member = await this.getMemberInWorkspace(ctx, memberId);
    if (!canManageRole(ctx.role, member.role) || !canManageRole(ctx.role, role)) {
      throw new ForbiddenException('You cannot change this member’s role');
    }
    if (member.role === 'owner' && role !== 'owner' && (await this.ownerCount(ctx.id)) <= 1) {
      throw new BadRequestException('A workspace must keep at least one owner');
    }
    const previous = member.role;
    member.role = role;
    await member.save();
    await this.audit.record({
      action: 'member.role_changed',
      actorId: actor.userId,
      workspaceId: ctx.id,
      targetType: 'user',
      targetId: String(member.userId),
      metadata: { from: previous, to: role },
      ip: actor.ip,
    });
    const [view] = (await this.listMembers(ctx)).filter((m) => m.id === memberId);
    return view;
  }

  /** Remove a member. Any member may remove themselves (leave); managers may remove others. */
  async removeMember(ctx: WorkspaceContext, memberId: string, actor: Actor): Promise<void> {
    const member = await this.getMemberInWorkspace(ctx, memberId);
    const isSelf = String(member.userId) === actor.userId;
    if (!isSelf && !canManageRole(ctx.role, member.role)) {
      throw new ForbiddenException('You cannot remove this member');
    }
    if (!isSelf && ctx.role !== 'owner' && ctx.role !== 'admin') {
      throw new ForbiddenException('You cannot remove members');
    }
    if (member.role === 'owner' && (await this.ownerCount(ctx.id)) <= 1) {
      throw new BadRequestException('The last owner cannot leave or be removed. Transfer ownership first.');
    }
    await member.deleteOne();
    await this.audit.record({
      action: isSelf ? 'member.left' : 'member.removed',
      actorId: actor.userId,
      workspaceId: ctx.id,
      targetType: 'user',
      targetId: String(member.userId),
      ip: actor.ip,
    });
  }

  async counts(ctx: WorkspaceContext): Promise<{ members: number }> {
    return { members: await this.members.countDocuments({ workspaceId: new Types.ObjectId(ctx.id) }).exec() };
  }

  private toSummary(w: WorkspaceDocument, role: Role): WorkspaceSummary {
    return { id: String(w._id), name: w.name, slug: w.slug, role, createdAt: w.createdAt };
  }
}
