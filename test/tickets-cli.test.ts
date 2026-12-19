import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { SEED_USERS } from '../src/db/seed.ts';
import { createPublishedEvent, createTestApp, type TestApp, userIdByEmail } from './helpers.ts';

const CLI = new URL('../src/cli/tickets.ts', import.meta.url).pathname;
const APPROVED = '4000000000000001';

let t: TestApp;
before(async () => {
  t = await createTestApp();
});
after(() => t.close());

async function cli(...args: string[]) {
  const { stdout } = await promisify(execFile)(process.execPath, [CLI, ...args], {
    env: { ...process.env, DATABASE_URL: t.config.databaseUrl },
  });
  return JSON.parse(stdout);
}

test('X-01-03: buy e show trazem o ingresso, com e sem usuário', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const { email } = SEED_USERS.participant;
  const [web, partner, refused] = await Promise.all([
    cli('buy', eventId, APPROVED, '--user', email),
    cli('buy', eventId, APPROVED),
    cli('buy', eventId, ''),
  ]);
  assert.deepEqual(refused, { ok: false, reason: 'invalid_card' });
  assert.equal(partner.ticket.channel, 'partner');
  assert.equal(partner.ticket.buyerUserId, null);
  const shown = await cli('show', web.ticket.id);
  assert.deepEqual(shown, web.ticket);
  assert.equal(shown.channel, 'web');
  assert.equal(shown.status, 'pending');
  assert.equal(shown.buyerUserId, await userIdByEmail(t.pool, email));
});

test('AC3: duas rajadas de 30 em processos diferentes dão 5 vendas no total', async () => {
  for (let round = 0; round < 3; round++) {
    const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
    const counts = await Promise.all([1, 2].map(() => cli('burst', eventId, APPROVED, '30')));
    const total = (key: string) => counts.reduce((sum, count) => sum + (count[key] ?? 0), 0);
    assert.equal(total('accepted'), 5);
    assert.equal(total('sold_out'), 55);
    const { rows } = await t.pool.query(
      'SELECT count(*)::int AS total FROM tickets WHERE event_id = $1',
      [eventId],
    );
    assert.equal(rows[0].total, 5);
  }
});

test('uso errado sai com código 1', async () => {
  for (const args of [[], ['buy'], ['burst', 'evt', APPROVED, '0'], ['show', 'tkt']]) {
    await assert.rejects(cli(...args), { code: 1 });
  }
});
