import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { createApp, CSRF, extractRefreshCookie, PASSWORD, registerUser, uniqueEmail } from './helpers';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(async () => {
    await app.close();
  });

  it('registers, returns no secrets, and sets a hardened refresh cookie', async () => {
    const res = await http().post('/api/v1/auth/register').send({ email: uniqueEmail(), name: 'Ada', password: PASSWORD }).expect(201);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenVersion/);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('ar_rt='))!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
  });

  it('creates a default workspace with the registrant as owner', async () => {
    const u = await registerUser(app);
    const res = await http().get('/api/v1/workspaces').set('Authorization', `Bearer ${u.accessToken}`).expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].role).toBe('owner');
  });

  it('rejects duplicate emails, weak passwords and unknown fields', async () => {
    const u = await registerUser(app);
    await http().post('/api/v1/auth/register').send({ email: u.email.toUpperCase(), name: 'X', password: PASSWORD }).expect(409);
    await http().post('/api/v1/auth/register').send({ email: uniqueEmail(), name: 'X', password: 'password1234' }).expect(400);
    await http().post('/api/v1/auth/register').send({ email: uniqueEmail(), name: 'X', password: PASSWORD, role: 'admin' }).expect(400);
  });

  it('rejects NoSQL operator injection in login', async () => {
    await http().post('/api/v1/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } }).expect(400);
  });

  it('uses the same error for unknown user and wrong password', async () => {
    const u = await registerUser(app);
    const a = await http().post('/api/v1/auth/login').send({ email: uniqueEmail('ghost'), password: PASSWORD }).expect(401);
    const b = await http().post('/api/v1/auth/login').send({ email: u.email, password: 'wrong password here' }).expect(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('locks the account after repeated failures', async () => {
    const u = await registerUser(app);
    for (let i = 0; i < 3; i++) {
      await http().post('/api/v1/auth/login').send({ email: u.email, password: 'wrong password here' }).expect(401);
    }
    // Correct password is now refused during lockout.
    await http().post('/api/v1/auth/login').send({ email: u.email, password: PASSWORD }).expect(401);
  });

  it('requires a valid bearer token on protected routes', async () => {
    await http().get('/api/v1/users/me').expect(401);
    await http().get('/api/v1/users/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
    const unsigned = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url') + '.' + Buffer.from('{"sub":"x"}').toString('base64url') + '.';
    await http().get('/api/v1/users/me').set('Authorization', `Bearer ${unsigned}`).expect(401);
  });

  it('rate-limits authentication endpoints', async () => {
    const prev = process.env.AUTH_RATE_LIMIT_PER_MINUTE;
    process.env.AUTH_RATE_LIMIT_PER_MINUTE = '3';
    // Separate app instance => separate limiter storage, so blocking doesn't leak into other tests.
    const isolated = await createApp();
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) {
        statuses.push((await request(isolated.getHttpServer()).post('/api/v1/auth/login').send({ email: uniqueEmail(), password: PASSWORD })).status);
      }
      expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
      expect(statuses.slice(3)).toEqual([429, 429]);
    } finally {
      process.env.AUTH_RATE_LIMIT_PER_MINUTE = prev;
      await isolated.close();
    }
  });

  describe('refresh rotation', () => {
    it('requires the CSRF header and an allowed origin', async () => {
      const u = await registerUser(app);
      await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).expect(403);
      await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).set({ ...CSRF, origin: 'https://evil.example' }).expect(403);
    });

    it('rotates tokens and detects reuse of a rotated token', async () => {
      const u = await registerUser(app);
      const r1 = await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).set(CSRF).expect(200);
      const cookie2 = extractRefreshCookie(r1);
      expect(cookie2).not.toBe(u.cookie);
      const r2 = await http().post('/api/v1/auth/refresh').set('Cookie', cookie2).set(CSRF).expect(200);
      const cookie3 = extractRefreshCookie(r2);

      // Replaying the original token immediately is treated as a benign multi-tab race...
      const race = await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).set(CSRF).expect(409);
      expect(race.body.code).toBe('REFRESH_RACE');
      expect((await http().post('/api/v1/auth/refresh').set('Cookie', cookie3).set(CSRF)).status).toBe(200);
    });

    it('revokes the whole family when a rotated token is replayed after the grace window', async () => {
      const u = await registerUser(app);
      const r1 = await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).set(CSRF).expect(200);
      const live = extractRefreshCookie(r1);
      const access = r1.body.accessToken as string;

      const realNow = Date.now;
      Date.now = () => realNow() + 60_000;
      try {
        const reuse = await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).set(CSRF).expect(401);
        expect(reuse.body.code).toBe('REFRESH_REUSE');
      } finally {
        Date.now = realNow;
      }
      // Attacker-or-victim's newer token and access token are dead too.
      await http().post('/api/v1/auth/refresh').set('Cookie', live).set(CSRF).expect(401);
      await http().get('/api/v1/users/me').set('Authorization', `Bearer ${access}`).expect(401);
    });

    it('logout revokes the session immediately (access token included)', async () => {
      const u = await registerUser(app);
      await http().post('/api/v1/auth/logout').set('Cookie', u.cookie).set(CSRF).expect(204);
      await http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).set(CSRF).expect(401);
      await http().get('/api/v1/users/me').set('Authorization', `Bearer ${u.accessToken}`).expect(401);
    });
  });

  describe('account', () => {
    it('updates profile and lists/revokes sessions', async () => {
      const u = await registerUser(app);
      const auth = { Authorization: `Bearer ${u.accessToken}` };
      const me = await http().patch('/api/v1/users/me').set(auth).send({ name: 'Renamed' }).expect(200);
      expect(me.body.name).toBe('Renamed');

      const second = await http().post('/api/v1/auth/login').send({ email: u.email, password: PASSWORD }).expect(200);
      const sessions = await http().get('/api/v1/users/me/sessions').set(auth).expect(200);
      expect(sessions.body).toHaveLength(2);
      const other = sessions.body.find((s: { current: boolean }) => !s.current);
      await http().delete(`/api/v1/users/me/sessions/${other.id}`).set(auth).expect(204);
      await http().get('/api/v1/users/me').set('Authorization', `Bearer ${second.body.accessToken}`).expect(401);
    });

    it('password change signs out every device and issues a fresh session', async () => {
      const u = await registerUser(app);
      const res = await http()
        .post('/api/v1/users/me/password')
        .set('Authorization', `Bearer ${u.accessToken}`)
        .send({ currentPassword: PASSWORD, newPassword: 'an entirely new passphrase' })
        .expect(200);
      await http().get('/api/v1/users/me').set('Authorization', `Bearer ${u.accessToken}`).expect(401);
      await http().get('/api/v1/users/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
      await http().post('/api/v1/auth/login').send({ email: u.email, password: PASSWORD }).expect(401);
      await http().post('/api/v1/auth/login').send({ email: u.email, password: 'an entirely new passphrase' }).expect(200);
    });

    it('rejects a wrong current password', async () => {
      const u = await registerUser(app);
      await http()
        .post('/api/v1/users/me/password')
        .set('Authorization', `Bearer ${u.accessToken}`)
        .send({ currentPassword: 'not my password at all', newPassword: 'an entirely new passphrase' })
        .expect(400);
    });
  });
});
