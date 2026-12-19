import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { createEvent } from '../src/events/events.ts';
import { newId } from '../src/ids.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import {
  createPublishedEvent,
  createTestApp,
  eventFields,
  login,
  postForm,
  type TestApp,
} from './helpers.ts';
import { DECLINED, getPage } from './participants.ts';
import { buyOnApi } from './partner-client.ts';

let t: TestApp;
let asA: string;
let asB: string;
let asParticipant: string;
before(async () => {
  t = await createTestApp({ gatewayDelayScale: 0 });
  const { organizerA, organizerB, participant } = SEED_USERS;
  [asA, asB, asParticipant] = await Promise.all([
    login(t.app, organizerA.email, organizerA.password),
    login(t.app, organizerB.email, organizerB.password),
    login(t.app, participant.email, participant.password),
  ]);
});
after(() => t.close());

const management = (eventId: string) => `/organizador/eventos/${eventId}`;
const post = (eventId: string, action: string, fields = {}, cookie = asA) =>
  postForm(t.app, `${management(eventId)}/${action}`, fields, cookie);
const cancel = (eventId: string, cookie = asA) => post(eventId, 'cancelar', {}, cookie);

/** Evento e ingressos como estão no banco. */
async function stored(eventId: string) {
  const event = await t.pool.query('SELECT * FROM events WHERE id = $1', [eventId]);
  const tickets = await t.pool.query('SELECT * FROM tickets WHERE event_id = $1 ORDER BY id', [
    eventId,
  ]);
  return { event: event.rows[0], tickets: tickets.rows };
}

/** Evento publicado com um ingresso confirmado, um usado, um recusado e um pendente. */
async function createSoldEvent() {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 10 });
  const buy = async (card?: string) => {
    const response = await buyOnApi(t.app, eventId, card);
    assert.equal(response.statusCode, 202);
    return response.json() as { ticketId: string; code: string };
  };
  const confirmed = await buy();
  const used = await buy();
  const declined = await buy(DECLINED);
  await settleDuePayments(t.pool);
  await post(eventId, 'check-in', { code: used.code });
  const pending = await buy();
  return { eventId, confirmed, used, declined, pending };
}

test('AC1 e AC2: o dono cancela pela gestão, e a resposta já encontra tudo mudado', async () => {
  // Criado antes: montar um evento aplica as respostas pendentes de todos.
  const untouched = await createSoldEvent();
  const { eventId, confirmed, used, declined, pending } = await createSoldEvent();
  const before = await stored(eventId);
  const untouchedBefore = await stored(untouched.eventId);
  const page = await getPage(t.app, management(eventId), asA);
  assert.ok(page.body.includes(`method="post" action="${management(eventId)}/cancelar"`));
  assert.match(page.body, /irreversível/);

  const response = await cancel(eventId);
  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.location, management(eventId));

  const { event, tickets } = await stored(eventId);
  assert.ok(event.cancelled_at);
  assert.deepEqual({ ...event, cancelled_at: null }, before.event);
  const expected: Record<string, string> = {
    [confirmed.ticketId]: 'refunded',
    [used.ticketId]: 'refunded',
    [declined.ticketId]: 'declined',
    [pending.ticketId]: 'cancelled',
  };
  // Só o status muda: valor pago, código e entrada registrada ficam.
  assert.deepEqual(
    tickets,
    before.tickets.map((ticket) => ({ ...ticket, status: expected[ticket.id] })),
  );
  assert.ok(tickets.find(({ id }) => id === used.ticketId)?.checked_in_at);
  assert.deepEqual(await stored(untouched.eventId), untouchedBefore);
});

test('AC1: repetir o cancelamento não causa erro nem efeito novo', async () => {
  const { eventId } = await createSoldEvent();
  await cancel(eventId);
  const before = await stored(eventId);
  for (let i = 0; i < 2; i++) {
    const response = await cancel(eventId);
    assert.equal(response.statusCode, 303);
    assert.equal(response.headers.location, management(eventId));
  }
  assert.deepEqual(await stored(eventId), before);
});

test('AC1: rascunho não mostra o botão, recusa com 409 e segue rascunho', async () => {
  const { organizerId } = await createPublishedEvent(t.pool);
  const eventId = await createEvent(t.pool, organizerId, {
    name: 'Rascunho de A',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    venue: 'Bar',
    capacity: 2,
    priceCents: 5_000,
  });
  const before = await stored(eventId);
  assert.doesNotMatch((await getPage(t.app, management(eventId), asA)).body, /\/cancelar"/);

  const response = await cancel(eventId);
  assert.equal(response.statusCode, 409);
  assert.match(response.body, /class="error"/);
  assert.match(response.body, /<dd>Rascunho<\/dd>/);
  assert.deepEqual(await stored(eventId), before);
  assert.equal((await post(eventId, 'publicar')).statusCode, 303);
  assert.equal((await cancel(eventId)).statusCode, 303);
});

test('AC3 e X-02-07: cancelado não oferece ação, e a requisição direta é rejeitada', async () => {
  const { eventId } = await createSoldEvent();
  await cancel(eventId);
  const before = await stored(eventId);

  const page = await getPage(t.app, management(eventId), asA);
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /<dd>Cancelado<\/dd>/);
  const rejected = [
    await post(eventId, 'editar', eventFields({ name: 'Outro nome', capacity: '50' })),
    await post(eventId, 'editar', eventFields({ name: '' })),
    await post(eventId, 'publicar'),
  ];
  for (const { statusCode } of rejected) assert.equal(statusCode, 409);
  for (const { body } of [page, ...rejected]) {
    assert.match(body, /data-metric/);
    assert.doesNotMatch(body, /\/(editar|publicar|cancelar)"/);
  }
  assert.deepEqual(await stored(eventId), before);
});

test('X-01-07: só o dono cancela', async () => {
  const { eventId } = await createSoldEvent();
  const before = await stored(eventId);
  for (const [cookie, status] of [
    [asB, 404],
    [asParticipant, 403],
    ['', 303],
  ] as const) {
    const response = await cancel(eventId, cookie);
    assert.equal(response.statusCode, status);
    if (status === 303) assert.equal(response.headers.location, '/entrar');
    assert.doesNotMatch(response.body, /Show no bar|data-metric/);
  }
  assert.deepEqual(await stored(eventId), before);
  assert.equal((await getPage(t.app, `/eventos/${eventId}`)).statusCode, 200);
  assert.equal((await buyOnApi(t.app, eventId)).statusCode, 202);
  for (const id of [newId('evt'), 'abc', '%00', "'"]) {
    assert.equal((await cancel(id)).statusCode, 404, id);
  }
});
