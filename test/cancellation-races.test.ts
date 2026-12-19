import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { withTransaction } from '../src/db/pool.ts';
import { SEED_USERS } from '../src/db/seed.ts';
import { lockEvent } from '../src/events/events.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import {
  createPublishedEvent,
  createTestApp,
  eventFields,
  login,
  postForm,
  shownMetrics,
  type TestApp,
  waitForBlocked,
} from './helpers.ts';
import { APPROVED, buyOnWeb, DECLINED, getPage, signUp } from './participants.ts';
import { buyOnApi } from './partner-client.ts';

let t: TestApp;
let organizer: string;
let buyer: string;
before(async () => {
  t = await createTestApp({ gatewayDelayScale: 0 });
  const { email, password } = SEED_USERS.organizerA;
  organizer = await login(t.app, email, password);
  buyer = (await signUp(t.app)).cookie;
});
after(() => t.close());

const management = (eventId: string) => `/organizador/eventos/${eventId}`;
const post = (eventId: string, action: string, fields = {}) =>
  postForm(t.app, `${management(eventId)}/${action}`, fields, organizer);
const cancel = (eventId: string) => post(eventId, 'cancelar');

async function storedTickets(eventId: string) {
  const { rows } = await t.pool.query<{ status: string; checked_in_at: Date | null }>(
    'SELECT status, checked_in_at FROM tickets WHERE event_id = $1',
    [eventId],
  );
  return rows;
}

/** Nada pendente nem confirmado, antes e depois de chegarem todas as respostas do gateway. */
async function assertFullyCancelled(eventId: string, label = '') {
  const tickets = await storedTickets(eventId);
  for (const { status } of tickets) assert.match(status, /^(refunded|cancelled|declined)$/, label);
  await settleDuePayments(t.pool);
  const sorted = (rows: typeof tickets) => rows.map(({ status }) => status).sort();
  assert.deepEqual(sorted(await storedTickets(eventId)), sorted(tickets), label);
  const metrics = shownMetrics((await getPage(t.app, management(eventId), organizer)).body);
  assert.deepEqual(
    metrics,
    {
      confirmed: '0',
      pending: '0',
      checkins: '0',
      available: '0',
      revenue: 'R$ 0,00',
      refunded: String(tickets.filter(({ status }) => status === 'refunded').length),
    },
    label,
  );
  return tickets;
}

/** Evento de lotação 10 com um ingresso confirmado. Devolve também o código dele. */
async function createEventWithConfirmed() {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 10 });
  const { code } = (await buyOnApi(t.app, eventId)).json();
  await settleDuePayments(t.pool);
  return { eventId, code: code as string };
}

test('AC4: cancelar no meio de uma rajada não deixa pendente nem confirmado', async () => {
  const seen = new Set<number>();
  for (let round = 0; round < 12; round++) {
    const { eventId, code } = await createEventWithConfirmed();
    const statuses: number[] = [];
    const cancelling: ReturnType<typeof cancel>[] = [];
    // Dez compradores em sequência, para ainda haver compra depois do cancelamento. Ele
    // sai, em dobro, depois de um número de respostas diferente em cada rodada.
    const purchases = Array.from({ length: 10 }, async (_, index) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const card = (index + attempt) % 3 === 0 ? DECLINED : APPROVED;
        const response = await buyOnApi(t.app, eventId, card);
        statuses.push(response.statusCode);
        if (statuses.length === round + 1) cancelling.push(cancel(eventId), cancel(eventId));
      }
    });
    let buying = true;
    const gateway = async () => {
      while (buying) await settleDuePayments(t.pool);
    };
    const entering = post(eventId, 'check-in', { code });
    const settling = gateway();
    await Promise.all(purchases);
    for (const response of await Promise.all(cancelling)) assert.equal(response.statusCode, 303);
    buying = false;
    await settling;
    assert.equal((await entering).statusCode, 200);

    const label = `rodada ${round}`;
    for (const status of statuses) assert.ok([202, 404, 409].includes(status), `${status}`);
    const tickets = await assertFullyCancelled(eventId, label);
    // O primeiro ingresso veio antes da rajada.
    const sold = statuses.filter((status) => status === 202).length;
    assert.equal(tickets.length, sold + 1, label);
    for (const status of statuses) seen.add(status);
  }
  assert.ok(seen.has(202) && seen.has(404), 'nenhuma rodada pegou a rajada no meio');
});

test('AC4: o que esperou atrás do cancelamento encontra o evento cancelado', async () => {
  const { eventId, code } = await createEventWithConfirmed();
  const pending = (await buyOnApi(t.app, eventId)).json();
  const { responses } = await withTransaction(t.pool, async (client) => {
    await lockEvent(client, eventId);
    const cancelling = cancel(eventId);
    await waitForBlocked(t.pool, 1);
    const behind = [
      buyOnApi(t.app, eventId),
      buyOnWeb(t.app, eventId, buyer),
      post(eventId, 'editar', eventFields({ name: 'Outro nome', capacity: '50' })),
      post(eventId, 'check-in', { code }),
      settleDuePayments(t.pool),
    ] as const;
    await waitForBlocked(t.pool, 1 + behind.length);
    // Em objeto: devolver a promessa direto faria a transação esperar por ela.
    return { responses: Promise.all([cancelling, ...behind]) };
  });
  const [cancelled, api, web, edit, checkIn] = await responses;
  assert.equal(cancelled.statusCode, 303);
  assert.equal(api.statusCode, 404);
  assert.equal(web.statusCode, 404);
  assert.equal(edit.statusCode, 409);
  assert.match(checkIn.body, /<strong>Evento cancelado<\/strong>/);

  const tickets = await assertFullyCancelled(eventId);
  assert.deepEqual(tickets.map(({ status }) => status).sort(), ['cancelled', 'refunded']);
  assert.ok(tickets.every(({ checked_in_at }) => checked_in_at === null));
  const { rows } = await t.pool.query('SELECT status FROM tickets WHERE id = $1', [
    pending.ticketId,
  ]);
  assert.equal(rows[0].status, 'cancelled');
});

test('AC4: o cancelamento alcança a compra e o check-in que estavam na frente', async () => {
  const { eventId, code } = await createEventWithConfirmed();
  const { responses } = await withTransaction(t.pool, async (client) => {
    await lockEvent(client, eventId);
    const ahead = [
      buyOnApi(t.app, eventId),
      buyOnWeb(t.app, eventId, buyer),
      post(eventId, 'check-in', { code }),
    ] as const;
    await waitForBlocked(t.pool, ahead.length);
    const cancelling = cancel(eventId);
    await waitForBlocked(t.pool, ahead.length + 1);
    return { responses: Promise.all([cancelling, ...ahead]) };
  });
  const [cancelled, api, web, checkIn] = await responses;
  assert.equal(cancelled.statusCode, 303);
  assert.equal(api.statusCode, 202);
  assert.equal(web.statusCode, 303);
  assert.equal(web.headers.location, '/meus-ingressos');
  // A página é montada depois da entrada e já pode mostrar o evento cancelado.
  assert.match(checkIn.body, /<strong>Entrada liberada<\/strong>/);

  const tickets = await assertFullyCancelled(eventId);
  assert.deepEqual(tickets.map(({ status }) => status).sort(), [
    'cancelled',
    'cancelled',
    'refunded',
  ]);
  assert.ok(tickets.some((ticket) => ticket.status === 'refunded' && ticket.checked_in_at));
});
