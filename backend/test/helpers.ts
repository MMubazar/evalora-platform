import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup-app';

export async function createApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bodyParser: false, logger: false });
  configureApp(app);
  await app.init();
  return app;
}

let counter = 0;
export function uniqueEmail(prefix = 'user'): string {
  counter += 1;
  return `${prefix}.${Date.now()}.${counter}@example.com`;
}

export const PASSWORD = 'correct horse battery staple';
export const CSRF = { 'x-requested-with': 'agentreliability', origin: 'http://localhost:3000' };

export interface TestUser {
  id: string;
  email: string;
  accessToken: string;
  cookie: string;
  workspaceId: string;
}

export function extractRefreshCookie(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const c = raw?.find((h) => h.startsWith('ar_rt='));
  if (!c) throw new Error('refresh cookie missing');
  return c.split(';')[0];
}

export async function registerUser(app: INestApplication<App>, name = 'Test User'): Promise<TestUser> {
  const email = uniqueEmail();
  const res = await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, name, password: PASSWORD }).expect(201);
  const ws = await request(app.getHttpServer()).get('/api/v1/workspaces').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
  return { id: res.body.user.id, email, accessToken: res.body.accessToken, cookie: extractRefreshCookie(res), workspaceId: ws.body[0].id };
}
