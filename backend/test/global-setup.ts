import { MongoMemoryServer } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';

declare global {
  var __MONGO__: MongoMemoryServer | undefined;
}

export default async function globalSetup(): Promise<void> {
  // Reuse a locally installed mongod when available to avoid a download.
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY ?? (existsSync('/usr/bin/mongod') ? '/usr/bin/mongod' : undefined);
  const mongo = await MongoMemoryServer.create({ binary: systemBinary ? { systemBinary } : undefined });
  globalThis.__MONGO__ = mongo;
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'fatal',
    MONGODB_URI: mongo.getUri('agentreliability_test'),
    RATE_LIMIT_MEMORY: 'true',
    JWT_ACCESS_SECRET: randomBytes(48).toString('base64'),
    ENCRYPTION_KEYS: `t1:${randomBytes(32).toString('base64')}`,
    CORS_ORIGINS: 'http://localhost:3000',
    COOKIE_SECURE: 'false',
    AUTH_MAX_FAILED_LOGINS: '3',
    AUTH_RATE_LIMIT_PER_MINUTE: '1000',
  });
}
