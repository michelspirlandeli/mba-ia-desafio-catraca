import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import {
  createPublishedEvent,
  createTestApp,
  login,
  postForm,
  shownMetrics,
  type TestApp,
} from './helpers.ts';
import { APPROVED, buyOnWeb, DECLINED, getPage, shownTickets, signUp } from './participants.ts';
import { buyOnApi, isListedOnApi, ticketOnApi } from './partner-client.ts';

let t: TestApp;
let organizer: string;
before(async () => {
  // Escala zero: a resposta vence na hora e só é aplicada quando o teste manda.
  t = await createTestApp({ gatewayDelayScale: 0 });
  const { email, password } = SEED_USERS.organizerA;
  organizer = await login(t.app, email, password);
});
after(() => t.close());

const management = (eventId: string) => `/organizador/eventos/${eventId}`;
const cancel = async (eventId: string) => {
  const response = await postForm(t.app, `${management(eventId)}/cancelar`, {}, organizer);
  assert.equal(response.statusCode, 303);
};
const checkIn = async (eventId: string, code: string) => {
  const url = `${management(eventId)}/check-in`;
  const { body } = await postForm(t.app, url, { code }, organizer);
  return /role="status"><strong>([^<]*)</.exec(body)?.[1];
};
const metrics = async (eventId: string) =>
  shownMetrics((await getPage(t.app, management(eventId), organizer)).body);

async function buyAsPartner(eventId: string, cardNumber = APPROVED) {
  const response = await buyOnApi(t.app, eventId, cardNumber);
  assert.equal(response.statusCode, 202);
  return response.json() as { ticketId: string; code: string };
}
const statusesOnApi = (tickets: { ticketId: string }[]) =>
  Promise.all(
    tickets.map(async ({ ticketId }) => (await ticketOnApi(t.app, ticketId)).status as string),
  );

test('X-02-07 e X-04-07: o evento sai da vitrine, e a página e a compra deixam de existir', async () => {
  const buyer = await signUp(t.app);
  const { eventId } = await createPublishedEvent(t.pool);
  const page = `/eventos/${eventId}`;
  assert.ok((await getPage(t.app, '/')).body.includes(`href="${page}"`));

  await cancel(eventId);
  assert.ok(!(await getPage(t.app, '/')).body.includes(eventId));
  for (const cookie of ['', buyer.cookie, organizer]) {
    assert.equal((await getPage(t.app, page, cookie)).statusCode, 404);
  }
  assert.equal((await buyOnWeb(t.app, eventId, buyer.cookie)).statusCode, 404);
  assert.deepEqual(await shownTickets(t.app, buyer.cookie), []);
});

test('X-04-07: "Meus ingressos" mostra estornado e cancelado, ainda com evento e código', async () => {
  const buyer = await signUp(t.app);
  const { eventId } = await createPublishedEvent(t.pool, { name: 'Show cancelado', capacity: 5 });
  await buyOnWeb(t.app, eventId, buyer.cookie, APPROVED);
  await buyOnWeb(t.app, eventId, buyer.cookie, DECLINED);
  await settleDuePayments(t.pool);
  await buyOnWeb(t.app, eventId, buyer.cookie, APPROVED);
  const before = await shownTickets(t.app, buyer.cookie);
  assert.deepEqual(before.map(({ status }) => status).sort(), [
    'Confirmado',
    'Pendente',
    'Recusado',
  ]);

  await cancel(eventId);
  const after: Record<string, string> = {
    Confirmado: 'Estornado',
    Pendente: 'Cancelado',
    Recusado: 'Recusado',
  };
  assert.deepEqual(
    await shownTickets(t.app, buyer.cookie),
    before.map((ticket) => ({ ...ticket, status: after[ticket.status as string] })),
  );
});

test('X-05-07: a API deixa de listar e de vender, e a consulta traz os status finais', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
  const confirmed = await buyAsPartner(eventId);
  const used = await buyAsPartner(eventId);
  const declined = await buyAsPartner(eventId, DECLINED);
  await settleDuePayments(t.pool);
  assert.equal(await checkIn(eventId, used.code), 'Entrada liberada');
  const pending = await buyAsPartner(eventId);
  assert.equal(await isListedOnApi(t.app, eventId), true);

  await cancel(eventId);
  assert.equal(await isListedOnApi(t.app, eventId), false);
  const refused = await buyOnApi(t.app, eventId);
  assert.equal(refused.statusCode, 404);
  assert.deepEqual(refused.json(), { error: 'event_not_available' });
  for (const [{ ticketId, code }, status, checkedIn] of [
    [confirmed, 'refunded', false],
    [used, 'refunded', true],
    [declined, 'declined', false],
    [pending, 'cancelled', false],
  ] as const) {
    const shown = await ticketOnApi(t.app, ticketId);
    assert.deepEqual(shown, { ticketId, code, eventId, status, checkedIn });
  }
});

test('X-03-07: a resposta que chega depois não muda cancelado nem estornado', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
  const confirmed = await buyAsPartner(eventId);
  await settleDuePayments(t.pool);
  const approvedLate = await buyAsPartner(eventId, APPROVED);
  const declinedLate = await buyAsPartner(eventId, DECLINED);
  await cancel(eventId);
  // Uma resposta repetida, como se o gateway avisasse de novo do ingresso já estornado.
  await t.pool.query('UPDATE payment_requests SET settled_at = NULL, approved = false');

  const tickets = [confirmed, approvedLate, declinedLate];
  const expected = ['refunded', 'cancelled', 'cancelled'];
  assert.deepEqual(await statusesOnApi(tickets), expected);
  assert.ok((await settleDuePayments(t.pool)) >= tickets.length);
  assert.deepEqual(await statusesOnApi(tickets), expected);
  assert.equal((await metrics(eventId)).refunded, '1');
});

test('X-06-07: o check-in responde que o evento foi cancelado, e o painel zera', async () => {
  const buyer = await signUp(t.app);
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
  await buyOnWeb(t.app, eventId, buyer.cookie);
  const [web] = await shownTickets(t.app, buyer.cookie);
  const used = await buyAsPartner(eventId);
  const declined = await buyAsPartner(eventId, DECLINED);
  await settleDuePayments(t.pool);
  await checkIn(eventId, used.code);
  const pending = await buyAsPartner(eventId);
  assert.deepEqual(await metrics(eventId), {
    confirmed: '2',
    pending: '1',
    checkins: '1',
    available: '2',
    revenue: 'R$ 200,00',
    refunded: '0',
  });

  await cancel(eventId);
  for (const code of [web?.code, used.code, declined.code, pending.code]) {
    assert.equal(await checkIn(eventId, String(code)), 'Evento cancelado');
  }
  assert.deepEqual(await metrics(eventId), {
    confirmed: '0',
    pending: '0',
    checkins: '0',
    available: '0',
    revenue: 'R$ 0,00',
    refunded: '2',
  });
});
