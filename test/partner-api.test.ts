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

const VALID = { buyerEmail: 'cliente@parceiro.test', cardNumber: APPROVED };

/** Compra com a chave padrão. `payload` em texto vai como está. */
const post = (
  eventId: string,
  payload: string | object = VALID,
  contentType = 'application/json',
) =>
  t.app.inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers: { 'x-api-key': API_KEY, 'content-type': contentType },
    payload,
  });

async function ticketsOf(eventId: string) {
  return (await t.pool.query('SELECT * FROM tickets WHERE event_id = $1', [eventId])).rows;
}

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

test('AC3: a compra responde 202 com três campos e cria o ingresso do canal de parceiro', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { priceCents: 12_345 });
  // Campo extra é ignorado, mesmo com o nome de um campo interno.
  const response = await post(eventId, {
    buyerEmail: 'Cliente@Parceiro.test',
    cardNumber: APPROVED,
    channel: 'web',
    priceCents: 1,
  });
  assert.equal(response.statusCode, 202);
  const [row, ...others] = await ticketsOf(eventId);
  assert.deepEqual(others, []);
  assert.deepEqual(response.json(), { ticketId: row.id, code: row.code, status: 'pending' });
  assert.equal(row.channel, 'partner');
  assert.equal(row.buyer_user_id, null);
  assert.equal(row.buyer_email, 'cliente@parceiro.test');
  assert.equal(row.price_cents, 12_345);
  assert.equal((await get(`/tickets/${row.id}`)).json().status, 'pending');
});

test('AC4: corpo inválido responde 422, antes de evento inexistente e de esgotado', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 1 });
  const invalid: [label: string, payload: string | object, contentType?: string][] = [
    ['vazio', ''],
    ['JSON quebrado', '{"buyerEmail":'],
    ['null', 'null'],
    ['array', '[]'],
    ['texto', '"abc"'],
    ['número', '1'],
    ['objeto vazio', {}],
    ['sem buyerEmail', { cardNumber: APPROVED }],
    ['sem cardNumber', { buyerEmail: VALID.buyerEmail }],
    ['e-mail malformado', { ...VALID, buyerEmail: 'abc' }],
    ['e-mail vazio', { ...VALID, buyerEmail: '' }],
    ['e-mail com nulo', { ...VALID, buyerEmail: 'a\0@b.test' }],
    ['e-mail longo', { ...VALID, buyerEmail: `${'a'.repeat(250)}@b.test` }],
    ['e-mail em array', { ...VALID, buyerEmail: [VALID.buyerEmail] }],
    ['cartão curto', { ...VALID, cardNumber: '123' }],
    ['cartão longo', { ...VALID, cardNumber: `${APPROVED}1` }],
    ['cartão com espaços', { ...VALID, cardNumber: '4000 0000 0000 0001' }],
    ['cartão numérico', { ...VALID, cardNumber: Number(APPROVED) }],
    ['grande demais', { ...VALID, extra: 'x'.repeat(2 * 1024 * 1024) }],
    ['texto puro', JSON.stringify(VALID), 'text/plain'],
    ['formulário', new URLSearchParams(VALID).toString(), 'application/x-www-form-urlencoded'],
    ['XML', '<a/>', 'application/xml'],
    ['Content-Type vazio', JSON.stringify(VALID), ''],
  ];
  const check = async (id: string) => {
    for (const [label, payload, contentType] of invalid) {
      const response = await post(id, payload, contentType);
      assert.equal(response.statusCode, 422, label);
      assert.equal(response.body, '{"error":"invalid_request"}', label);
    }
  };
  await check(newId('evt'));
  await check(eventId);
  assert.deepEqual(await ticketsOf(eventId), []);
  assert.equal((await post(eventId)).statusCode, 202);
  await check(eventId);

  // Sem corpo e sem `Content-Type`.
  const url = `/api/partner/events/${eventId}/purchases`;
  const empty = await t.app.inject({ method: 'POST', url, headers: { 'x-api-key': API_KEY } });
  assert.equal(empty.statusCode, 422);
  assert.equal(empty.body, '{"error":"invalid_request"}');
});

test('AC4: evento fora de venda responde 404, mesmo esgotado', async () => {
  const cancelled = await createPublishedEvent(t.pool, { capacity: 1 });
  assert.equal((await post(cancelled.eventId)).statusCode, 202);
  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [cancelled.eventId]);
  for (const id of [cancelled.eventId, newId('evt'), 'abc', '%00', '%zz', 'x'.repeat(5_000)]) {
    const response = await post(id);
    assert.equal(response.statusCode, 404, id);
    assert.equal(response.body, '{"error":"event_not_available"}', id);
  }
});

test('AC4: sem vaga responde 409 e não cria ingresso', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 1 });
  assert.equal((await post(eventId)).statusCode, 202);
  const response = await post(eventId);
  assert.equal(response.statusCode, 409);
  assert.equal(response.body, '{"error":"sold_out"}');
  assert.equal((await ticketsOf(eventId)).length, 1);
  assert.equal((await listed(eventId))?.availableSeats, 0);
});

test('corpo grande demais não fecha a conexão com o envio em curso', async () => {
  // Fechar ali faria o cliente que ainda envia perder a resposta.
  const response = await post(newId('evt'), 'x'.repeat(2 * 1024 * 1024));
  assert.equal(response.statusCode, 422);
  assert.notEqual(response.headers.connection, 'close');
});
