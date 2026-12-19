import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { createPublishedEvent, createTestApp, login, type TestApp } from './helpers.ts';
import { buyOnWeb, getPage, shownTickets, signUp } from './participants.ts';

const PATH = '/meus-ingressos';
const LINK = `href="${PATH}"`;

let t: TestApp;
before(async () => {
  t = await createTestApp();
});
after(() => t.close());

async function codesOf(eventId: string): Promise<string[]> {
  const { rows } = await t.pool.query(
    'SELECT code FROM tickets WHERE event_id = $1 ORDER BY created_at',
    [eventId],
  );
  return rows.map(({ code }) => code);
}

test('AC1: mostra evento, data, status e o código do banco, mais recentes primeiro', async () => {
  const { cookie } = await signUp(t.app);
  const first = await createPublishedEvent(t.pool, { name: 'Primeiro' });
  const second = await createPublishedEvent(t.pool, { name: '<b>Segundo</b>' });
  for (const { eventId } of [first, second]) await buyOnWeb(t.app, eventId, cookie);

  const [firstCode] = await codesOf(first.eventId);
  const [secondCode] = await codesOf(second.eventId);
  const common = { date: '05/12/2099 21:00', status: 'Pendente' };
  assert.deepEqual(await shownTickets(t.app, cookie), [
    { event: '&lt;b&gt;Segundo&lt;/b&gt;', code: secondCode, ...common },
    { event: 'Primeiro', code: firstCode, ...common },
  ]);
});

test('AC1: cada status tem o seu rótulo, mesmo com o evento cancelado', async () => {
  const { cookie } = await signUp(t.app);
  const { eventId } = await createPublishedEvent(t.pool);
  await buyOnWeb(t.app, eventId, cookie);
  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [eventId]);
  const labels = {
    confirmed: 'Confirmado',
    declined: 'Recusado',
    cancelled: 'Cancelado',
    refunded: 'Estornado',
  };
  for (const [status, label] of Object.entries(labels)) {
    await t.pool.query('UPDATE tickets SET status = $2 WHERE event_id = $1', [eventId, status]);
    const [ticket, ...others] = await shownTickets(t.app, cookie);
    assert.equal(ticket?.status, label);
    assert.deepEqual(others, []);
  }
});

test('AC3: cada participante vê só os próprios ingressos', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const buyers = [await signUp(t.app), await signUp(t.app)];
  for (const { cookie } of buyers) await buyOnWeb(t.app, eventId, cookie);
  const codes = await codesOf(eventId);
  for (const [index, { cookie }] of buyers.entries()) {
    const shown = await shownTickets(t.app, cookie);
    assert.deepEqual(
      shown.map(({ code }) => code),
      [codes[index]],
    );
  }

  const empty = await getPage(t.app, PATH, (await signUp(t.app)).cookie);
  assert.equal(empty.statusCode, 200);
  assert.ok(empty.body.includes('Você ainda não tem ingressos.'));
});

test('AC3: só o participante abre a página e tem o link na navegação', async () => {
  const visitor = await getPage(t.app, PATH);
  assert.equal(visitor.statusCode, 303);
  assert.equal(visitor.headers.location, '/entrar');
  const { email, password } = SEED_USERS.organizerA;
  const organizer = await login(t.app, email, password);
  assert.equal((await getPage(t.app, PATH, organizer)).statusCode, 403);

  const participant = await signUp(t.app);
  assert.ok((await getPage(t.app, '/', participant.cookie)).body.includes(LINK));
  for (const cookie of ['', organizer]) {
    assert.ok(!(await getPage(t.app, '/', cookie)).body.includes(LINK));
  }
});
