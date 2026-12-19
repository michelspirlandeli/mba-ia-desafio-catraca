import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { SESSION_COOKIE } from '../src/accounts/session.ts';
import { buildApp } from '../src/app.ts';
import { type Config, loadConfig } from '../src/config.ts';
import { migrate } from '../src/db/migrate.ts';
import { createPool, type Pool } from '../src/db/pool.ts';
import { seed } from '../src/db/seed.ts';

export type TestApp = {
  app: FastifyInstance;
  pool: Pool;
  config: Config;
  close: () => Promise<void>;
};

async function runAsAdmin(sql: string): Promise<void> {
  const admin = createPool(loadConfig(process.env).databaseUrl);
  try {
    await admin.query(sql);
  } finally {
    await admin.end();
  }
}

/** Aplicação sobre um banco novo, migrado e com seed. `close()` apaga o banco. */
export async function createTestApp(overrides: Partial<Config> = {}): Promise<TestApp> {
  const name = `test_${randomBytes(8).toString('hex')}`;
  await runAsAdmin(`CREATE DATABASE ${name}`);

  const url = new URL(loadConfig(process.env).databaseUrl);
  url.pathname = `/${name}`;
  const config = { ...loadConfig({ DATABASE_URL: url.href }), ...overrides };
  const pool = createPool(config.databaseUrl);
  await migrate(pool);
  await seed(pool);
  const app = buildApp({ pool, config });

  return {
    app,
    pool,
    config,
    close: async () => {
      await app.close();
      await pool.end();
      await runAsAdmin(`DROP DATABASE ${name} WITH (FORCE)`);
    },
  };
}

/** Envia um formulário, com o cookie de sessão se houver. */
export function postForm(
  app: FastifyInstance,
  url: string,
  fields: Record<string, string>,
  cookie = '',
) {
  return app.inject({
    method: 'POST',
    url,
    headers: { 'content-type': 'application/x-www-form-urlencoded', cookie },
    payload: new URLSearchParams(fields).toString(),
  });
}

/** Cabeçalho `Cookie` a partir da resposta que abriu a sessão. */
export function sessionCookie(response: { cookies: { name: string; value: string }[] }): string {
  const cookie = response.cookies.find(({ name }) => name === SESSION_COOKIE);
  if (!cookie?.value) throw new Error('A resposta não abriu sessão');
  return `${cookie.name}=${cookie.value}`;
}

/** Entra e devolve o cabeçalho `Cookie`. */
export async function login(app: FastifyInstance, email: string, password: string) {
  return sessionCookie(await postForm(app, '/entrar', { email, password }));
}
