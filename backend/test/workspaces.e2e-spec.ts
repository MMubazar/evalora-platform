import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, registerUser, type TestUser } from './helpers';

describe('Workspaces, RBAC & isolation (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());
  const as = (u: TestUser) => ({ Authorization: `Bearer ${u.accessToken}` });

  let owner: TestUser;
  let admin: TestUser;
  let dev: TestUser;
  let viewer: TestUser;
  let outsider: TestUser;
  const members: Record<string, string> = {};

  beforeAll(async () => {
    app = await createApp();
    [owner, admin, dev, viewer, outsider] = await Promise.all(
      ['Owner', 'Admin', 'Dev', 'Viewer', 'Outsider'].map((n) => registerUser(app, n)),
    );
    for (const [u, role] of [[admin, 'admin'], [dev, 'developer'], [viewer, 'viewer']] as const) {
      const res = await http().post(`/api/v1/workspaces/${owner.workspaceId}/members`).set(as(owner)).send({ email: u.email, role }).expect(201);
      members[role] = res.body.id;
    }
  });
  afterAll(async () => {
    await app.close();
  });

  const ws = () => `/api/v1/workspaces/${owner.workspaceId}`;

  describe('isolation', () => {
    it('non-members get 404 for every workspace route (no existence leak)', async () => {
      await http().get(ws()).set(as(outsider)).expect(404);
      await http().get(`${ws()}/members`).set(as(outsider)).expect(404);
      await http().patch(ws()).set(as(outsider)).send({ name: 'Pwned' }).expect(404);
      await http().get(`${ws()}/audit-logs`).set(as(outsider)).expect(404);
    });

    it('cannot act on a member id from another workspace via own workspace (IDOR)', async () => {
      // Outsider owns their own workspace and tries to change a member of owner's workspace through it.
      await http()
        .patch(`/api/v1/workspaces/${outsider.workspaceId}/members/${members.viewer}`)
        .set(as(outsider))
        .send({ role: 'admin' })
        .expect(404);
      await http().delete(`/api/v1/workspaces/${outsider.workspaceId}/members/${members.viewer}`).set(as(outsider)).expect(404);
    });

    it('lists only workspaces the user belongs to', async () => {
      const res = await http().get('/api/v1/workspaces').set(as(outsider)).expect(200);
      expect(res.body.map((w: { id: string }) => w.id)).toEqual([outsider.workspaceId]);
    });

    it('rejects malformed ids', async () => {
      await http().get('/api/v1/workspaces/not-an-id').set(as(owner)).expect(404);
      await http().patch(`${ws()}/members/xyz`).set(as(owner)).send({ role: 'viewer' }).expect(400);
    });
  });

  describe('RBAC', () => {
    it('all roles can read the workspace and members', async () => {
      for (const u of [owner, admin, dev, viewer]) {
        await http().get(ws()).set(as(u)).expect(200);
        await http().get(`${ws()}/members`).set(as(u)).expect(200);
      }
    });

    it('developers and viewers cannot manage members or settings', async () => {
      for (const u of [dev, viewer]) {
        await http().patch(ws()).set(as(u)).send({ name: 'Nope' }).expect(403);
        await http().post(`${ws()}/members`).set(as(u)).send({ email: outsider.email, role: 'viewer' }).expect(403);
        await http().get(`${ws()}/audit-logs`).set(as(u)).expect(403);
      }
    });

    it('admins manage non-owners but cannot grant or touch owner', async () => {
      await http().patch(`${ws()}/members/${members.viewer}`).set(as(admin)).send({ role: 'developer' }).expect(200);
      await http().patch(`${ws()}/members/${members.viewer}`).set(as(admin)).send({ role: 'owner' }).expect(403);
      const list = await http().get(`${ws()}/members`).set(as(admin)).expect(200);
      const ownerMember = list.body.find((m: { role: string }) => m.role === 'owner');
      await http().patch(`${ws()}/members/${ownerMember.id}`).set(as(admin)).send({ role: 'viewer' }).expect(403);
      await http().delete(`${ws()}/members/${ownerMember.id}`).set(as(admin)).expect(403);
      await http().patch(`${ws()}/members/${members.viewer}`).set(as(admin)).send({ role: 'viewer' }).expect(200);
    });

    it('only the owner can delete, and it requires name confirmation', async () => {
      await http().delete(ws()).set(as(admin)).send({ confirmName: 'x' }).expect(403);
    });

    it('the last owner cannot be demoted or leave', async () => {
      const list = await http().get(`${ws()}/members`).set(as(owner)).expect(200);
      const me = list.body.find((m: { userId: string }) => m.userId === owner.id);
      await http().patch(`${ws()}/members/${me.id}`).set(as(owner)).send({ role: 'admin' }).expect(400);
      await http().delete(`${ws()}/members/${me.id}`).set(as(owner)).expect(400);
    });

    it('any member can leave', async () => {
      const extra = await registerUser(app, 'Leaver');
      const added = await http().post(`${ws()}/members`).set(as(owner)).send({ email: extra.email, role: 'viewer' }).expect(201);
      await http().delete(`${ws()}/members/${added.body.id}`).set(as(extra)).expect(204);
      await http().get(ws()).set(as(extra)).expect(404);
    });

    it('records audit entries readable by admins', async () => {
      const res = await http().get(`${ws()}/audit-logs?limit=5`).set(as(admin)).expect(200);
      expect(res.body.items.length).toBeGreaterThan(0);
      expect(res.body.items[0]).toHaveProperty('action');
    });
  });

  it('owner can soft-delete a workspace; it disappears for all members', async () => {
    const u = await registerUser(app, 'Deleter');
    const created = await http().post('/api/v1/workspaces').set(as(u)).send({ name: 'Temp Space' }).expect(201);
    await http().delete(`/api/v1/workspaces/${created.body.id}`).set(as(u)).send({ confirmName: 'wrong' }).expect(400);
    await http().delete(`/api/v1/workspaces/${created.body.id}`).set(as(u)).send({ confirmName: 'Temp Space' }).expect(204);
    await http().get(`/api/v1/workspaces/${created.body.id}`).set(as(u)).expect(404);
    const list = await http().get('/api/v1/workspaces').set(as(u)).expect(200);
    expect(list.body.map((w: { id: string }) => w.id)).not.toContain(created.body.id);
  });
});
