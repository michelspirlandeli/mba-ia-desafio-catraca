import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { createEvent } from '../src/events/events.ts';
import { newId } from '../src/ids.ts';
import { createPublishedEvent, createTestApp, login, postForm, type TestApp } from './helpers.ts';
import { APPROVED, buyOnWeb, getPage, signUp } from './participants.ts';

const SOLD_OUT = 'Ingressos esgotados';
const FORM = 'name="cardNumber"';

let t: TestApp;
let buyer: { email: string; cookie: string };
let organizer: string;
before(async () => {
  // Nada aplica as respostas do gateway aqui: toda compra continua pendente.
  t = await createTestApp();
  buyer = await signUp(t.app);
  const { email, password } = SEED_USERS.organizerA;
  organizer = await login(t.app, email, password);
});
after(() => t.close());

async function ticketsOf(eventId: string) {
  const { rows } = await t.pool.query(
    `SELECT tickets.*, users.email AS user_email
     FROM tickets LEFT JOIN users ON users.id = buyer_user_id WHERE event_id = $1`,
    [eventId],
  );
  return rows;
}

test('AC1: a compra redireciona e cria um ingresso web pendente do participante', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const page = await getPage(t.app, `/eventos/${eventId}`, buyer.cookie);
  assert.equal(page.statusCode, 200);
  assert.ok(page.body.includes(`action="/eventos/${eventId}/comprar"`));
  assert.ok(page.body.includes(FORM));
  assert.ok(!page.body.includes(SOLD_OUT));

  const response = await buyOnWeb(t.app, eventId, buyer.cookie, `  ${APPROVED} `);
  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.location, '/meus-ingressos');
  const tickets = await ticketsOf(eventId);
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].status, 'pending');
  assert.equal(tickets[0].channel, 'web');
  assert.equal(tickets[0].user_email, buyer.email);
  assert.equal(tickets[0].buyer_email, buyer.email);
});

test('AC2: sem vaga, a mensagem toma o lugar da compra e responde à tentativa', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 1 });
  assert.equal((await buyOnWeb(t.app, eventId, buyer.cookie)).statusCode, 303);

  const other = await signUp(t.app);
  for (const cookie of ['', other.cookie, buyer.cookie, organizer]) {
    const { statusCode, body } = await getPage(t.app, `/eventos/${eventId}`, cookie);
    assert.equal(statusCode, 200);
    assert.ok(body.includes(SOLD_OUT));
    assert.ok(!body.includes(FORM));
    assert.ok(!body.includes('para comprar'));
  }
  const refused = await buyOnWeb(t.app, eventId, other.cookie);
  assert.equal(refused.statusCode, 409);
  assert.ok(refused.body.includes(SOLD_OUT));
  assert.ok(!refused.body.includes(FORM));
  assert.equal((await ticketsOf(eventId)).length, 1);
});

test('AC2: 10 participantes ao mesmo tempo em lotação 3 dão 3 vendas e 7 recusas', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 3 });
  const buyers = await Promise.all(Array.from({ length: 10 }, () => signUp(t.app)));
  const responses = await Promise.all(buyers.map(({ cookie }) => buyOnWeb(t.app, eventId, cookie)));
  const withStatus = (status: number) => responses.filter((r) => r.statusCode === status);
  assert.equal(withStatus(303).length, 3);
  assert.equal(withStatus(409).length, 7);
  assert.ok(withStatus(409).every(({ body }) => body.includes(SOLD_OUT)));
  assert.equal((await ticketsOf(eventId)).length, 3);
});

test('AC3: visitante é levado a entrar, e organizador não compra', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const visit = await getPage(t.app, `/eventos/${eventId}`);
  assert.match(visit.body, /<main>.*href="\/entrar".*<\/main>/s);
  const organizerVisit = await getPage(t.app, `/eventos/${eventId}`, organizer);
  assert.ok(organizerVisit.body.includes('Contas de organizador não compram ingressos.'));
  for (const { statusCode, body } of [visit, organizerVisit]) {
    assert.equal(statusCode, 200);
    assert.ok(!body.includes(FORM));
    assert.ok(!body.includes(SOLD_OUT));
  }

  const visitor = await buyOnWeb(t.app, eventId);
  assert.equal(visitor.statusCode, 303);
  assert.equal(visitor.headers.location, '/entrar');
  assert.equal((await buyOnWeb(t.app, eventId, organizer)).statusCode, 403);
  assert.deepEqual(await ticketsOf(eventId), []);
});

test('AC4: cartão inválido responde 422 com mensagem, sem ingresso nem eco do número', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const url = `/eventos/${eventId}/comprar`;
  const cards = ['987', '', '98765432109876543', 'abcdefghijklmnop', '9876 5432 1098 7654'];
  for (const card of [...cards, undefined]) {
    const fields: Record<string, string> = card === undefined ? {} : { cardNumber: card };
    const response = await postForm(t.app, url, fields, buyer.cookie);
    assert.equal(response.statusCode, 422, String(card));
    assert.ok(response.body.includes('Informe um número de cartão com 16 dígitos.'));
    assert.ok(response.body.includes(FORM));
    assert.ok(!response.body.includes(SOLD_OUT));
    if (card) assert.ok(!response.body.includes(card), card);
  }
  const withoutBody = await t.app.inject({
    method: 'POST',
    url,
    headers: { cookie: buyer.cookie },
  });
  assert.equal(withoutBody.statusCode, 422);
  assert.deepEqual(await ticketsOf(eventId), []);
});

test('AC4: cartão inválido em evento esgotado não oferece a compra', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 1 });
  await buyOnWeb(t.app, eventId, buyer.cookie);
  const response = await buyOnWeb(t.app, eventId, buyer.cookie, '123');
  assert.equal(response.statusCode, 422);
  assert.ok(response.body.includes(SOLD_OUT));
  assert.ok(!response.body.includes(FORM));
});

test('X-02-04: rascunho, cancelado e inexistente respondem 404 à compra', async () => {
  const cancelled = await createPublishedEvent(t.pool);
  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [cancelled.eventId]);
  const draft = await createEvent(t.pool, cancelled.organizerId, {
    name: 'Rascunho',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    venue: 'Bar',
    capacity: 2,
    priceCents: 100,
  });
  for (const id of [draft, cancelled.eventId, newId('evt'), 'abc', 'evt_%00']) {
    for (const card of [APPROVED, '123']) {
      assert.equal((await buyOnWeb(t.app, id, buyer.cookie, card)).statusCode, 404, id);
    }
    assert.equal((await getPage(t.app, `/eventos/${id}`, buyer.cookie)).statusCode, 404, id);
  }
  assert.deepEqual(await ticketsOf(draft), []);
  assert.deepEqual(await ticketsOf(cancelled.eventId), []);
});
