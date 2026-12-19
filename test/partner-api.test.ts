import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { newId } from '../src/ids.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import { type Purchase, purchaseTicket } from '../src/tickets/purchase.ts';
import { createPublishedEvent, createTestApp, type TestApp, userIdByEmail } from './helpers.ts';

const API_KEY = 'catraca-parceiro-dev-key';

let t: TestApp;
before(async () => {
  t = await createTestApp({ gatewayDelayScale: 0 });
});
after(() => t.close());

const APPROVED = '4000000000000001';

/** Consulta com a chave padrão. */
const get = (path: string) =>
  t.app.inject({ url: `/api/partner${path}`, headers: { 'x-api-key': API_KEY } });

type ListedEvent = { id: string; availableSeats: number };
const listed = async (eventId: string) =>
  (await get('/events')).json<ListedEvent[]>().find(({ id }) => id === eventId);

const ROUTES = [
  ['GET', '/events'],
  ['POST', `/events/${newId('evt')}/purchases`],
  ['GET', `/tickets/${newId('tkt')}`],
] as const;

test('AC1: sem chave ou com chave errada, as três rotas respondem 401', async () => {
  const keys = [undefined, '', 'errada', `${API_KEY}x`, API_KEY.toUpperCase()];
  const bodies = [
    undefined,
    { type: 'application/json', payload: '{quebrado' },
    { type: 'application/json', payload: JSON.stringify({ buyerEmail: 'x' }) },
    { type: 'application/xml', payload: '<a/>' },
    { type: 'application/json', payload: 'x'.repeat(2 * 1024 * 1024) },
  ];
  const others = [
    ['GET', '/nao-existe'],
    ['GET', '/tickets/%zz'],
  ] as const;
  for (const [method, path] of [...ROUTES, ...others]) {
    for (const key of keys) {
      for (const body of method === 'POST' ? bodies : [undefined]) {
        const response = await t.app.inject({
          method,
          url: `/api/partner${path}`,
          headers: {
            ...(key !== undefined && { 'x-api-key': key }),
            ...(body && { 'content-type': body.type }),
          },
          payload: body?.payload,
        });
        const label = `${method} ${path} ${key} ${body?.type}`;
        assert.equal(response.statusCode, 401, label);
        assert.match(response.headers['content-type'] as string, /^application\/json/);
        assert.equal(response.body, '{"error":"unauthorized"}', label);
      }
    }
  }
});

test('rota desconhecida sob o prefixo responde 404 em JSON; fora dele, em HTML', async () => {
  const headers = { 'x-api-key': API_KEY };
  const inside = await t.app.inject({ url: '/api/partner/nao-existe', headers });
  assert.equal(inside.statusCode, 404);
  assert.deepEqual(inside.json(), { error: 'not_found' });
  for (const url of ['/api/outra', '/eventos/%zz', '/eventos/%ff?x=1']) {
    const outside = await t.app.inject({ url, headers });
    assert.equal(outside.statusCode, 404, url);
    assert.match(outside.body, /Página não encontrada/);
  }
});

test('AC2: a listagem traz só eventos à venda, com exatamente os cinco campos', async () => {
  const { eventId } = await createPublishedEvent(t.pool, {
    name: 'Workshop "ação"',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    capacity: 7,
    priceCents: 12_345,
  });
  const cancelled = await createPublishedEvent(t.pool);
  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [cancelled.eventId]);

  const response = await get('/events');
  assert.equal(response.statusCode, 200);
  assert.match(response.headers['content-type'] as string, /^application\/json/);
  assert.ok(Array.isArray(response.json()));
  assert.deepEqual(await listed(eventId), {
    id: eventId,
    name: 'Workshop "ação"',
    startsAt: '2099-12-05T21:00:00-03:00',
    priceCents: 12_345,
    availableSeats: 7,
  });
  assert.equal(await listed(cancelled.eventId), undefined);
});

test('AC5: a consulta traz ingresso dos dois canais, em todos os status', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 10 });
  const { email } = SEED_USERS.participant;
  const buyerUserId = await userIdByEmail(t.pool, email);
  const buyers = [{ channel: 'partner' }, { channel: 'web', buyerUserId }] as const;
  for (const buyer of buyers) {
    const purchase: Purchase = { ...buyer, eventId, buyerEmail: email, cardNumber: APPROVED };
    const bought = await purchaseTicket(t.pool, t.config, purchase);
    assert.ok(bought.ok);
    const { id, code } = bought.ticket;
    const expected = { ticketId: id, code, eventId, status: 'pending', checkedIn: false };
    const response = await get(`/tickets/${id}`);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), expected);

    await settleDuePayments(t.pool);
    assert.deepEqual((await get(`/tickets/${id}`)).json(), { ...expected, status: 'confirmed' });

    await t.pool.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [id]);
    for (const status of ['confirmed', 'refunded']) {
      await t.pool.query('UPDATE tickets SET status = $2 WHERE id = $1', [id, status]);
      const checkedIn = { ...expected, status, checkedIn: true };
      assert.deepEqual((await get(`/tickets/${id}`)).json(), checkedIn);
    }
    await t.pool.query('UPDATE tickets SET checked_in_at = NULL WHERE id = $1', [id]);
    for (const status of ['declined', 'cancelled']) {
      await t.pool.query('UPDATE tickets SET status = $2 WHERE id = $1', [id, status]);
      assert.deepEqual((await get(`/tickets/${id}`)).json(), { ...expected, status });
    }
  }
});

test('AC5: ingresso inexistente ou com id malformado responde 404', async () => {
  for (const id of [newId('tkt'), newId('evt'), 'abc', '%00', '%zz', '%ff', 'x'.repeat(5_000)]) {
    const response = await get(`/tickets/${id}`);
    assert.equal(response.statusCode, 404, id);
    assert.equal(response.body, '{"error":"ticket_not_found"}', id);
  }
});

test('erro inesperado responde 500 em JSON, sem detalhe', async (context) => {
  context.mock.method(t.pool, 'query', async () => {
    throw new Error('segredo do banco');
  });
  const response = await get('/events');
  assert.equal(response.statusCode, 500);
  assert.equal(response.body, '{"error":"internal_error"}');
});
