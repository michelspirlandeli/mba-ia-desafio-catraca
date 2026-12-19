import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { withTransaction } from '../src/db/pool.ts';
import { SEED_USERS } from '../src/db/seed.ts';
import { createEvent, lockEvent } from '../src/events/events.ts';
import { newId } from '../src/ids.ts';
import { checkIn } from '../src/operations/checkin.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import { purchaseTicket } from '../src/tickets/purchase.ts';
import type { TicketStatus } from '../src/tickets/status.ts';
import { findTicket } from '../src/tickets/tickets.ts';
import {
  createPublishedEvent,
  createTestApp,
  login,
  postForm,
  shownMetrics,
  type TestApp,
  userIdByEmail,
  waitForBlocked,
} from './helpers.ts';

const INVALID = 'Ingresso inválido para este evento';
const CANCELLED = 'Evento cancelado';
const NOT_CONFIRMED = 'Ingresso não confirmado';
const USED = 'Ingresso já utilizado';
const ADMITTED = 'Entrada liberada';
const MESSAGES = [INVALID, CANCELLED, NOT_CONFIRMED, USED, ADMITTED];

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
const get = (eventId: string, cookie = asA) =>
  t.app.inject({ url: management(eventId), headers: { cookie } });
const post = (eventId: string, code: string, cookie = asA) =>
  postForm(t.app, `${management(eventId)}/check-in`, { code }, cookie);
const shownMessages = (body: string) => MESSAGES.filter((message) => body.includes(message));
const cancel = (eventId: string) =>
  t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [eventId]);

/** Compra e aplica a resposta, a não ser que o final do cartão seja `null`. */
async function buy(eventId: string, ending: '0001' | '0002' | null = '0001') {
  const result = await purchaseTicket(t.pool, t.config, {
    eventId,
    channel: 'partner',
    buyerEmail: 'cliente@parceiro.test',
    cardNumber: `400000000000${ending ?? '0001'}`,
  });
  assert.ok(result.ok);
  if (ending) await settleDuePayments(t.pool);
  return result.ticket;
}

const setTicket = (ticketId: string, status: TicketStatus, checkedIn = false) =>
  t.pool.query(
    `UPDATE tickets SET status = $2, checked_in_at = CASE WHEN $3 THEN now() END WHERE id = $1`,
    [ticketId, status, checkedIn],
  );
const checkedInAt = async (ticketId: string) => (await findTicket(t.pool, ticketId))?.checkedInAt;

/** Faz o check-in pela página e exige uma única mensagem, em destaque. */
async function messageFor(eventId: string, code: string): Promise<string | undefined> {
  const response = await post(eventId, code);
  assert.equal(response.statusCode, 200);
  const messages = shownMessages(response.body);
  assert.equal(messages.length, 1, `${code.slice(0, 20)}: ${messages}`);
  assert.ok(response.body.includes(`role="status"><strong>${messages[0]}</strong>`));
  return messages[0];
}

test('AC1 e AC3: libera a entrada uma vez, com o painel já atualizado na resposta', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const { id, code } = await buy(eventId);
  assert.equal(shownMetrics((await get(eventId)).body).checkins, '0');

  const first = await post(eventId, code);
  assert.deepEqual(shownMessages(first.body), [ADMITTED]);
  assert.equal(shownMetrics(first.body).checkins, '1');
  const enteredAt = await checkedInAt(id);
  assert.ok(enteredAt);

  const second = await post(eventId, code);
  assert.deepEqual(shownMessages(second.body), [USED]);
  assert.deepEqual(shownMetrics(second.body), {
    confirmed: '1',
    pending: '0',
    checkins: '1',
    available: '1',
    revenue: 'R$ 100,00',
    refunded: '0',
  });
  assert.deepEqual(await checkedInAt(id), enteredAt);
});

test('AC1: ingresso que não está confirmado não entra', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 10 });
  const declined = await buy(eventId, '0002');
  const pending = await buy(eventId, null);
  assert.equal(await messageFor(eventId, declined.code), NOT_CONFIRMED);
  assert.equal(await messageFor(eventId, pending.code), NOT_CONFIRMED);
  assert.equal(await checkedInAt(pending.id), null);

  for (const status of ['cancelled', 'refunded'] as const) {
    await setTicket(pending.id, status);
    assert.equal(await messageFor(eventId, pending.code), NOT_CONFIRMED);
  }
  // Precedência: o status vem antes da entrada já registrada.
  await setTicket(pending.id, 'refunded', true);
  assert.equal(await messageFor(eventId, pending.code), NOT_CONFIRMED);
});

test('AC1: código inexistente, vazio ou estranho é inválido, nunca erro', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  await buy(eventId);
  for (const code of ['ZZZZZZZZ', '', '   ', 'x'.repeat(100_000), '\0', "' OR 1=1 --", '<b>%']) {
    assert.equal(await messageFor(eventId, code), INVALID);
  }
  const type = 'application/x-www-form-urlencoded';
  for (const [payload, contentType] of [
    ['', type],
    ['outro=1', type],
    ['code=A&code=B', type],
    ['code=%00', type],
    ['code=%ZZ%FF', type],
    ['{"code":{"a":1}}', 'application/json'],
  ]) {
    const response = await t.app.inject({
      method: 'POST',
      url: `${management(eventId)}/check-in`,
      headers: { cookie: asA, 'content-type': contentType },
      payload,
    });
    assert.equal(response.statusCode, 200, payload);
    assert.deepEqual(shownMessages(response.body), [INVALID], payload);
  }
});

test('AC1: o código vale em minúsculas e com espaços nas pontas', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const { code } = await buy(eventId);
  assert.equal(await messageFor(eventId, `  ${code.toLowerCase()} `), ADMITTED);
  assert.equal(await messageFor(eventId, code), USED);
});

test('X-02-06: código de outro evento é inválido e continua valendo no evento dele', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const organizerId = await userIdByEmail(t.pool, SEED_USERS.organizerB.email);
  const ofB = await createEvent(t.pool, organizerId, {
    name: 'Evento de B',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    venue: 'Outro bar',
    capacity: 2,
    priceCents: 5_000,
  });
  await postForm(t.app, `${management(ofB)}/publicar`, {}, asB);
  const sameOwner = await createPublishedEvent(t.pool);
  for (const [otherId, cookie] of [
    [ofB, asB],
    [sameOwner.eventId, asA],
  ] as const) {
    const { id, code } = await buy(otherId);
    assert.equal(await messageFor(eventId, code), INVALID);
    assert.equal(await checkedInAt(id), null);
    assert.deepEqual(shownMessages((await post(otherId, code, cookie)).body), [ADMITTED]);
  }
});

test('AC1: evento cancelado vem antes do ingresso, e código de outro evento antes dele', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 10 });
  const other = await createPublishedEvent(t.pool);
  const foreign = await buy(other.eventId);
  const confirmed = await buy(eventId);
  const codes = [confirmed.code, (await buy(eventId, '0002')).code];
  for (const status of ['refunded', 'confirmed'] as const) {
    const entered = await buy(eventId);
    await setTicket(entered.id, status, true);
    codes.push(entered.code);
  }
  codes.push((await buy(eventId, null)).code);
  await cancel(eventId);

  for (const code of codes) assert.equal(await messageFor(eventId, code), CANCELLED);
  assert.equal(await checkedInAt(confirmed.id), null);
  assert.equal(await messageFor(eventId, foreign.code), INVALID);
  assert.equal(await messageFor(eventId, 'ZZZZZZZZ'), INVALID);
});

test('AC1: sem check-in, a página não cita mensagem; o campo aparece depois de publicar', async () => {
  const { eventId, organizerId } = await createPublishedEvent(t.pool);
  await buy(eventId);
  const draftId = await createEvent(t.pool, organizerId, {
    name: 'Rascunho de A',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    venue: 'Bar',
    capacity: 2,
    priceCents: 5_000,
  });
  const field = 'name="code"';

  const draft = (await get(draftId)).body;
  const published = (await get(eventId)).body;
  await cancel(eventId);
  const cancelled = (await get(eventId)).body;
  assert.ok(!draft.includes(field) && published.includes(field) && cancelled.includes(field));
  for (const body of [draft, published, cancelled]) assert.deepEqual(shownMessages(body), []);
});

test('AC2: dez check-ins simultâneos do mesmo código liberam uma única entrada', async () => {
  for (let round = 0; round < 5; round++) {
    const { eventId } = await createPublishedEvent(t.pool);
    const { code } = await buy(eventId);
    const responses = await Promise.all(Array.from({ length: 10 }, () => post(eventId, code)));
    const messages = responses.flatMap(({ body }) => shownMessages(body)).sort();
    assert.deepEqual(messages, [ADMITTED, ...Array(9).fill(USED)]);
    assert.equal(shownMetrics((await get(eventId)).body).checkins, '1');
  }
});

test('AC2: check-ins parados juntos na trava entram um de cada vez', async () => {
  const key = await createPublishedEvent(t.pool);
  const { code } = await buy(key.eventId);
  let waiting: Promise<unknown[]> | undefined;
  await withTransaction(t.pool, async (client) => {
    await lockEvent(client, key.eventId);
    waiting = Promise.all(Array.from({ length: 5 }, () => checkIn(t.pool, { ...key, code })));
    await waitForBlocked(t.pool, 5);
  });
  assert.deepEqual((await waiting)?.sort(), ['admitted', ...Array(4).fill('already_used')]);
});

test('o check-in que esperou o cancelamento enxerga o evento cancelado', async () => {
  const key = await createPublishedEvent(t.pool);
  const { id, code } = await buy(key.eventId);
  let waiting: Promise<unknown> | undefined;
  await withTransaction(t.pool, async (client) => {
    await lockEvent(client, key.eventId);
    waiting = checkIn(t.pool, { ...key, code });
    await waitForBlocked(t.pool, 1);
    await client.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [key.eventId]);
  });
  assert.equal(await waiting, 'event_cancelled');
  assert.equal(await checkedInAt(id), null);
});

test('X-01-06: só o dono vê o painel e faz check-in', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { name: 'Segredo de A' });
  const { id, code } = await buy(eventId);
  for (const [cookie, status] of [
    [asB, 404],
    [asParticipant, 403],
    ['', 303],
  ] as const) {
    for (const response of [await get(eventId, cookie), await post(eventId, code, cookie)]) {
      assert.equal(response.statusCode, status);
      if (status === 303) assert.equal(response.headers.location, '/entrar');
      assert.deepEqual(shownMessages(response.body), []);
      assert.doesNotMatch(response.body, /Segredo de A|data-metric/);
    }
  }
  assert.equal(await checkedInAt(id), null);
  for (const unknown of [newId('evt'), 'abc', '%00']) {
    assert.equal((await post(unknown, code)).statusCode, 404);
  }
  assert.equal(await messageFor(eventId, code), ADMITTED);
});
