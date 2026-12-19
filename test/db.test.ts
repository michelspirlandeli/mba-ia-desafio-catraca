import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { migrate } from '../src/db/migrate.ts';
import { withTransaction } from '../src/db/pool.ts';
import { SEED_USERS, seed } from '../src/db/seed.ts';
import { isId, newId } from '../src/ids.ts';
import { createTestApp, login, type TestApp } from './helpers.ts';

let t: TestApp;
before(async () => {
  t = await createTestApp();
});
after(() => t.close());

test('AC2: migrar e carregar a seed de novo não duplica e restaura as contas', async () => {
  const { email, password } = SEED_USERS.participant;
  await t.pool.query(
    `UPDATE users SET name = 'x', password_hash = 'x', role = 'organizer' WHERE email = $1`,
    [email],
  );
  await Promise.all([migrate(t.pool), migrate(t.pool)]);
  await seed(t.pool);
  await seed(t.pool);

  const { rows } = await t.pool.query(
    'SELECT role, count(*)::int AS total FROM users GROUP BY role ORDER BY role',
  );
  assert.deepEqual(rows, [
    { role: 'organizer', total: 2 },
    { role: 'participant', total: 1 },
  ]);
  for (const user of Object.values(SEED_USERS)) {
    assert.ok(await login(t.app, user.email, user.password));
  }
  assert.ok(await login(t.app, email, password));
});

test('withTransaction grava no sucesso e desfaz no erro', async () => {
  const rename = (name: string) =>
    `UPDATE users SET name = '${name}' WHERE email = '${SEED_USERS.organizerA.email}'`;
  const currentName = async () => {
    const { rows } = await t.pool.query('SELECT name FROM users WHERE email = $1', [
      SEED_USERS.organizerA.email,
    ]);
    return rows[0].name;
  };

  assert.equal(
    await withTransaction(t.pool, async (client) => {
      await client.query(rename('gravado'));
      return 'ok';
    }),
    'ok',
  );
  assert.equal(await currentName(), 'gravado');

  await assert.rejects(
    withTransaction(t.pool, async (client) => {
      await client.query(rename('desfeito'));
      throw new Error('falha proposital');
    }),
    /falha proposital/,
  );
  assert.equal(await currentName(), 'gravado');
});

test('a queda da conexão no meio da transação vira erro, sem derrubar o processo', async () => {
  await assert.rejects(
    withTransaction(t.pool, async (client) => {
      const { rows } = await client.query('SELECT pg_backend_pid() AS pid');
      const closed = new Promise((resolve) => client.once('end', resolve));
      await t.pool.query('SELECT pg_terminate_backend($1)', [rows[0].pid]);
      await closed;
      await client.query('SELECT 1');
    }),
  );
  assert.equal(await withTransaction(t.pool, async () => 'ok'), 'ok');
});

test('ids têm prefixo e formato verificável', () => {
  const id = newId('usr');
  assert.match(id, /^usr_[0-9a-z]{16}$/);
  assert.ok(isId('usr', id));
  for (const value of [id.slice(0, -1), `${id}a`, `${id}\n`, id.replace('usr', 'evt'), '', null]) {
    assert.ok(!isId('usr', value));
  }
});

test('a configuração tem padrões e rejeita valor inválido', () => {
  const env = { DATABASE_URL: 'postgres://db/x' };
  assert.deepEqual(loadConfig(env), {
    port: 3000,
    databaseUrl: 'postgres://db/x',
    partnerApiKey: 'catraca-parceiro-dev-key',
    gatewayDelayScale: 1,
  });
  assert.equal(loadConfig({ ...env, GATEWAY_DELAY_SCALE: '0.1' }).gatewayDelayScale, 0.1);
  assert.throws(() => loadConfig({}));
  assert.throws(() => loadConfig({ ...env, GATEWAY_DELAY_SCALE: 'x' }));
});
