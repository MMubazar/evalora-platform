import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ClientMeta, type ClientMetaInfo, CurrentUser, CurrentWorkspace, RequirePermission } from '../common/decorators';
import type { AuthUser, WorkspaceContext } from '../common/types';
import { ParseObjectIdPipe } from '../common/dto/mongo-id.pipe';
import { CursorPaginationDto } from '../common/dto/pagination.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { WorkspacesService } from './workspaces.service';
import { WorkspaceGuard } from './workspace.guard';
import { AddMemberDto, CreateWorkspaceDto, DeleteWorkspaceDto, UpdateMemberDto, UpdateWorkspaceDto } from './dto/workspace.dto';

@ApiTags('workspaces')
@ApiBearerAuth()
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditLogsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.workspaces.listForUser(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateWorkspaceDto, @ClientMeta() meta: ClientMetaInfo) {
    return this.workspaces.create(dto.name, { userId: user.id, ip: meta.ip });
  }

  @Get(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermission('workspace:read')
  async get(@CurrentWorkspace() ws: WorkspaceContext) {
    const [summary, counts] = await Promise.all([this.workspaces.get(ws), this.workspaces.counts(ws)]);
    return { ...summary, counts };
  }

  @Patch(':workspaceId')
  @UseGuards(WorkspaceGuard)
  @RequirePermission('workspace:update')
  rename(@CurrentWorkspace() ws: WorkspaceContext, @CurrentUser() user: AuthUser, @Body() dto: UpdateWorkspaceDto, @ClientMeta() meta: ClientMetaInfo) {
    return this.workspaces.rename(ws, dto.name, { userId: user.id, ip: meta.ip });
  }

  @Delete(':workspaceId')
  @HttpCode(204)
  @UseGuards(WorkspaceGuard)
  @RequirePermission('workspace:delete')
  async remove(@CurrentWorkspace() ws: WorkspaceContext, @CurrentUser() user: AuthUser, @Body() dto: DeleteWorkspaceDto, @ClientMeta() meta: ClientMetaInfo) {
    await this.workspaces.softDelete(ws, dto.confirmName, { userId: user.id, ip: meta.ip });
  }

  @Get(':workspaceId/members')
  @UseGuards(WorkspaceGuard)
  @RequirePermission('members:read')
  members(@CurrentWorkspace() ws: WorkspaceContext) {
    return this.workspaces.listMembers(ws);
  }

  @Post(':workspaceId/members')
  @UseGuards(WorkspaceGuard)
  @RequirePermission('members:manage')
  addMember(@CurrentWorkspace() ws: WorkspaceContext, @CurrentUser() user: AuthUser, @Body() dto: AddMemberDto, @ClientMeta() meta: ClientMetaInfo) {
    return this.workspaces.addMember(ws, dto.email, dto.role, { userId: user.id, ip: meta.ip });
  }

  @Patch(':workspaceId/members/:memberId')
  @UseGuards(WorkspaceGuard)
  @RequirePermission('members:manage')
  updateMember(
    @CurrentWorkspace() ws: WorkspaceContext,
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseObjectIdPipe) memberId: string,
    @Body() dto: UpdateMemberDto,
    @ClientMeta() meta: ClientMetaInfo,
  ) {
    return this.workspaces.updateMemberRole(ws, memberId, dto.role, { userId: user.id, ip: meta.ip });
  }

  /** Managers remove members; any member may remove themselves (leave). Enforced in the service. */
  @Delete(':workspaceId/members/:memberId')
  @HttpCode(204)
  @UseGuards(WorkspaceGuard)
  @RequirePermission('workspace:read')
  async removeMember(
    @CurrentWorkspace() ws: WorkspaceContext,
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseObjectIdPipe) memberId: string,
    @ClientMeta() meta: ClientMetaInfo,
  ) {
    await this.workspaces.removeMember(ws, memberId, { userId: user.id, ip: meta.ip });
  }

  @Get(':workspaceId/audit-logs')
  @UseGuards(WorkspaceGuard)
  @RequirePermission('audit:read')
  auditLogs(@CurrentWorkspace() ws: WorkspaceContext, @Query() q: CursorPaginationDto) {
    return this.audit.listForWorkspace(ws.id, q.limit, q.cursor);
  }
}
