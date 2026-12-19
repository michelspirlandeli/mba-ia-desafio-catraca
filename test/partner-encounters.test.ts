import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import {
  createPublishedEvent,
  createTestApp,
  eventFields,
  login,
  postForm,
  type TestApp,
} from './helpers.ts';

const APPROVED = '4000000000000001';
const DECLINED = '4000000000000002';

let t: TestApp;
let baseUrl: string;
before(async () => {
  t = await createTestApp({ gatewayDelayScale: 0 });
  baseUrl = `${await t.app.listen({ host: '127.0.0.1', port: 0 })}/api/partner`;
});
after(() => t.close());

// Por HTTP de verdade, com a chave da configuração padrão escrita por extenso.
const headers = { 'x-api-key': 'catraca-parceiro-dev-key' };

async function buy(eventId: string, cardNumber = APPROVED) {
  const response = await fetch(`${baseUrl}/events/${eventId}/purchases`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ buyerEmail: 'cliente@parceiro.test', cardNumber }),
  });
  return { status: response.status, body: await response.text() };
}

async function listed(eventId: string) {
  const response = await fetch(`${baseUrl}/events`, { headers });
  assert.equal(response.status, 200);
  const events = (await response.json()) as { id: string; availableSeats: number }[];
  return events.find(({ id }) => id === eventId);
}

const seats = async (eventId: string) => (await listed(eventId))?.availableSeats;

test('X-01-05: a chave da configuração padrão autentica sem nenhum outro passo', async () => {
  const response = await fetch(`${baseUrl}/events`, { headers });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
});

test('X-02-05: publicar na gestão põe o evento na listagem; rascunho não vende', async () => {
  const { email, password } = SEED_USERS.organizerA;
  const organizer = await login(t.app, email, password);
  const fields = eventFields({
    name: 'Meetup',
    startsAt: '2099-12-05T21:00',
    capacity: '40',
    price: '1.234,56',
  });
  const created = await postForm(t.app, '/organizador/eventos', fields, organizer);
  const eventId = created.headers.location?.split('/').at(-1) as string;

  assert.equal(await listed(eventId), undefined);
  const refused = { status: 404, body: '{"error":"event_not_available"}' };
  assert.deepEqual(await buy(eventId), refused);

  await postForm(t.app, `/organizador/eventos/${eventId}/publicar`, {}, organizer);
  assert.deepEqual(await listed(eventId), {
    id: eventId,
    name: 'Meetup',
    startsAt: '2099-12-05T21:00:00-03:00',
    priceCents: 123_456,
    availableSeats: 40,
  });
  assert.equal((await buy(eventId)).status, 202);
});

test('X-03-05: as vagas caem na compra pendente, voltam na recusa e não na aprovação', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 2 });
  assert.equal(await seats(eventId), 2);
  const { ticketId } = JSON.parse((await buy(eventId, DECLINED)).body);
  assert.equal(await seats(eventId), 1);
  await settleDuePayments(t.pool);
  assert.equal(await seats(eventId), 2);
  const ticket = await fetch(`${baseUrl}/tickets/${ticketId}`, { headers });
  assert.equal(((await ticket.json()) as { status: string }).status, 'declined');

  await buy(eventId);
  await settleDuePayments(t.pool);
  assert.equal(await seats(eventId), 1);
});

test('X-03-05: 30 compras simultâneas em lotação 5 dão 5 x 202 e 25 x 409, em 8 eventos', async () => {
  for (let round = 0; round < 8; round++) {
    const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
    const results = await Promise.all(Array.from({ length: 30 }, () => buy(eventId)));
    const accepted = results.filter(({ status }) => status === 202);
    const refused = results.filter(({ status }) => status === 409);
    assert.equal(accepted.length, 5, `rodada ${round}`);
    assert.equal(refused.length, 25, `rodada ${round}`);
    assert.ok(refused.every(({ body }) => body === '{"error":"sold_out"}'));
    assert.equal(new Set(accepted.map(({ body }) => JSON.parse(body).code)).size, 5);
    const { rows } = await t.pool.query(
      'SELECT count(*)::int AS total FROM tickets WHERE event_id = $1',
      [eventId],
    );
    assert.equal(rows[0].total, 5);
    assert.equal(await seats(eventId), 0);
  }
});
