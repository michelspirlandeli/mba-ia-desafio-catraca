import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { SESSION_COOKIE } from '../src/accounts/session.ts';
import { buildApp } from '../src/app.ts';
import { type Config, loadConfig } from '../src/config.ts';
import { migrate } from '../src/db/migrate.ts';
import { createPool, type Pool } from '../src/db/pool.ts';
import { SEED_USERS, seed } from '../src/db/seed.ts';
import { createEvent, type OwnedEventKey, publishEvent } from '../src/events/events.ts';
import type { EventForm, EventInput } from '../src/events/input.ts';
import { toDateTimeField } from '../src/format.ts';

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

/** Campos válidos do formulário de evento, com início daqui a 30 dias. */
export function eventFields(fields: Partial<EventForm> = {}): EventForm {
  return {
    name: 'Show no bar',
    startsAt: toDateTimeField(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
    venue: 'Bar da Esquina',
    capacity: '2',
    price: '100,00',
    ...fields,
  };
}

/** Números do painel, como aparecem na página de gestão. */
export function shownMetrics(body: string): Record<string, string> {
  const metrics = body.matchAll(/<dd data-metric="(\w+)">([^<]*)<\/dd>/g);
  return Object.fromEntries(Array.from(metrics, ([, name, value]) => [name, value]));
}

export async function userIdByEmail(pool: Pool, email: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [
    email,
  ]);
  if (!rows[0]) throw new Error(`Usuário ${email} não existe`);
  return rows[0].id;
}

/** Evento do organizador A, já à venda, com lotação 2 e preço de R$ 100,00 por padrão. */
export async function createPublishedEvent(
  pool: Pool,
  input: Partial<EventInput> = {},
): Promise<OwnedEventKey> {
  const organizerId = await userIdByEmail(pool, SEED_USERS.organizerA.email);
  const eventId = await createEvent(pool, organizerId, {
    name: 'Show no bar',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    venue: 'Bar da Esquina',
    capacity: 2,
    priceCents: 10_000,
    ...input,
  });
  const key = { eventId, organizerId };
  await publishEvent(pool, key);
  return key;
}

/** Espera até `total` conexões deste banco estarem paradas em uma trava. */
export async function waitForBlocked(pool: Pool, total: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (let blocked = 0; blocked < total; ) {
    if (Date.now() > deadline) throw new Error(`${blocked} de ${total} conexões na trava`);
    const { rows } = await pool.query(
      `SELECT count(*)::int AS blocked FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    blocked = rows[0].blocked;
  }
}
