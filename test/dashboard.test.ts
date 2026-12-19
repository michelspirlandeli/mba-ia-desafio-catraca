import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import { purchaseTicket } from '../src/tickets/purchase.ts';
import {
  createPublishedEvent,
  createTestApp,
  eventFields,
  login,
  postForm,
  shownMetrics,
  type TestApp,
  userIdByEmail,
} from './helpers.ts';

const APPROVED = '4000000000000001';
const DECLINED = '4000000000000002';
const ZEROS = {
  confirmed: '0',
  pending: '0',
  checkins: '0',
  available: '5',
  revenue: 'R$ 0,00',
  refunded: '0',
};

let t: TestApp;
let organizer: string;
let participantId: string;
before(async () => {
  t = await createTestApp({ gatewayDelayScale: 0 });
  const { organizerA, participant } = SEED_USERS;
  organizer = await login(t.app, organizerA.email, organizerA.password);
  participantId = await userIdByEmail(t.pool, participant.email);
});
after(() => t.close());

const managementPage = async (eventId: string) =>
  (await t.app.inject({ url: `/organizador/eventos/${eventId}`, headers: { cookie: organizer } }))
    .body;
const metricsOf = async (eventId: string) => shownMetrics(await managementPage(eventId));
const edit = (eventId: string, fields: Parameters<typeof eventFields>[0]) =>
  postForm(t.app, `/organizador/eventos/${eventId}/editar`, eventFields(fields), organizer);

async function buy(eventId: string, channel: 'web' | 'partner', cardNumber = APPROVED) {
  const { email } = SEED_USERS.participant;
  const result = await purchaseTicket(t.pool, t.config, {
    eventId,
    buyerEmail: email,
    cardNumber,
    ...(channel === 'web' ? { channel, buyerUserId: participantId } : { channel }),
  });
  assert.ok(result.ok);
  return result.ticket.id;
}

test('AC3: rascunho e publicado sem vendas mostram zeros, com o rótulo ao lado do valor', async () => {
  const fields = eventFields({ capacity: '5' });
  const created = await postForm(t.app, '/organizador/eventos', fields, organizer);
  const url = String(created.headers.location);
  const eventId = url.split('/').at(-1) ?? '';

  assert.deepEqual(await metricsOf(eventId), ZEROS);
  await postForm(t.app, `${url}/publicar`, {}, organizer);
  const page = await managementPage(eventId);
  assert.deepEqual(shownMetrics(page), ZEROS);
  for (const [label, metric] of [
    ['Confirmados', 'confirmed'],
    ['Pendentes', 'pending'],
    ['Check-ins', 'checkins'],
    ['Vagas disponíveis', 'available'],
    ['Receita', 'revenue'],
    ['Estornados', 'refunded'],
  ]) {
    assert.ok(page.includes(`<dt>${label}</dt><dd data-metric="${metric}">`), label);
  }
});

test('AC4 e X-03-06: a receita soma o valor pago nos dois canais, não o preço atual', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 5, priceCents: 10_000 });
  await buy(eventId, 'web');
  await buy(eventId, 'partner');
  assert.equal((await edit(eventId, { capacity: '5', price: '150,00' })).statusCode, 303);
  await buy(eventId, 'partner');
  assert.deepEqual(await metricsOf(eventId), { ...ZEROS, pending: '3', available: '2' });

  await settleDuePayments(t.pool);
  const confirmed = { ...ZEROS, confirmed: '3', available: '2', revenue: 'R$ 350,00' };
  assert.deepEqual(await metricsOf(eventId), confirmed);

  // Pendente ocupa vaga sem virar receita; a recusa devolve a vaga.
  await buy(eventId, 'web', DECLINED);
  assert.deepEqual(await metricsOf(eventId), { ...confirmed, pending: '1', available: '1' });
  await settleDuePayments(t.pool);
  assert.deepEqual(await metricsOf(eventId), confirmed);
});

test('AC3 e X-03-06: cada status, dos dois canais, conta só no seu número', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 50, priceCents: 1_000 });
  const other = await createPublishedEvent(t.pool, { capacity: 5 });
  await buy(other.eventId, 'web');

  // Quantidades distintas por status, para uma troca entre eles aparecer.
  const quantities = { confirmed: 5, pending: 4, refunded: 3, declined: 2, cancelled: 1 };
  for (const [status, quantity] of Object.entries(quantities)) {
    for (let i = 0; i < quantity; i++) {
      const ticketId = await buy(eventId, i % 2 ? 'web' : 'partner');
      // Os dois primeiros dos status que aceitam check-in já entraram.
      const checkedIn = i < 2 && ['confirmed', 'refunded'].includes(status);
      await t.pool.query(
        `UPDATE tickets SET status = $2, checked_in_at = CASE WHEN $3 THEN now() END WHERE id = $1`,
        [ticketId, status, checkedIn],
      );
    }
  }
  const expected = {
    confirmed: '5',
    pending: '4',
    checkins: '2',
    available: '41',
    revenue: 'R$ 50,00',
    refunded: '3',
  };
  assert.deepEqual(await metricsOf(eventId), expected);

  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [eventId]);
  assert.deepEqual(await metricsOf(eventId), { ...expected, available: '0' });
});

test('AC3: a receita passa do limite de um inteiro de 32 bits sem erro', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 30, priceCents: 100_000_000 });
  for (let i = 0; i < 30; i++) await buy(eventId, 'partner');
  await settleDuePayments(t.pool);
  assert.equal((await metricsOf(eventId)).revenue, 'R$ 30.000.000,00');
});

test('AC3: a edição rejeitada também traz o painel', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
  const rejected = await edit(eventId, { name: '' });
  assert.equal(rejected.statusCode, 422);
  assert.deepEqual(shownMetrics(rejected.body), ZEROS);
});
