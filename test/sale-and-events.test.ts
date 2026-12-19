import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { withTransaction } from '../src/db/pool.ts';
import { SEED_USERS } from '../src/db/seed.ts';
import { getOnSale, lockEvent, updateEvent } from '../src/events/events.ts';
import type { EventInput } from '../src/events/input.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import { listOnSaleWithSeats } from '../src/tickets/on-sale.ts';
import { purchaseTicket } from '../src/tickets/purchase.ts';
import { countOccupied } from '../src/tickets/seats.ts';
import { findTicket } from '../src/tickets/tickets.ts';
import {
  createPublishedEvent,
  createTestApp,
  eventFields,
  login,
  postForm,
  type TestApp,
  waitForBlocked,
} from './helpers.ts';

const APPROVED = '4000000000000001';
const DECLINED = '4000000000000002';

let t: TestApp;
let organizer: string;
before(async () => {
  t = await createTestApp({ gatewayDelayScale: 0 });
  const { email, password } = SEED_USERS.organizerA;
  organizer = await login(t.app, email, password);
});
after(() => t.close());

const buy = (eventId: string, cardNumber = APPROVED) =>
  purchaseTicket(t.pool, t.config, {
    eventId,
    channel: 'partner',
    buyerEmail: 'cliente@parceiro.test',
    cardNumber,
  });
const edit = (eventId: string, fields: Parameters<typeof eventFields>[0]) =>
  postForm(t.app, `/organizador/eventos/${eventId}/editar`, eventFields(fields), organizer);

/** Vagas na página do evento, conferidas com as da vitrine. */
async function shownSeats(eventId: string): Promise<number> {
  const seatsIn = (body = '') => /Vagas disponíveis<\/dt><dd>(\d+)<\/dd>/.exec(body)?.[1];
  const page = seatsIn((await t.app.inject(`/eventos/${eventId}`)).body);
  const article = (await t.app.inject('/')).body
    .split('<article>')
    .find((part) => part.includes(eventId));
  assert.equal(seatsIn(article), page);
  const listed = (await listOnSaleWithSeats(t.pool)).find(({ id }) => id === eventId);
  assert.equal(String(listed?.availableSeats), page);
  return Number(page);
}

test('X-02-03b: lotação menor que as vagas ocupadas responde 422 e não grava', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 3 });
  const confirmed = await buy(eventId);
  await settleDuePayments(t.pool);
  const pending = await buy(eventId);
  assert.ok(confirmed.ok && pending.ok);
  const stored = await getOnSale(t.pool, eventId);

  const rejected = await edit(eventId, { capacity: '1', name: 'Nome digitado' });
  assert.equal(rejected.statusCode, 422);
  assert.match(rejected.body, /A lotação não pode ser menor que as vagas já ocupadas/);
  assert.equal(rejected.body.match(/class="error"/g)?.length, 1);
  assert.ok(rejected.body.includes('value="Nome digitado"'));
  assert.deepEqual(await getOnSale(t.pool, eventId), stored);

  assert.equal((await edit(eventId, { capacity: '2' })).statusCode, 303);
  assert.equal(await shownSeats(eventId), 0);
  assert.deepEqual(await buy(eventId), { ok: false, reason: 'sold_out' });
  assert.equal((await edit(eventId, { capacity: '3' })).statusCode, 303);
  assert.equal(await shownSeats(eventId), 1);
  assert.ok((await buy(eventId)).ok);
});

test('X-02-03b: as vagas da vitrine caem na compra e voltam na recusa', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 2 });
  assert.equal(await shownSeats(eventId), 2);
  await buy(eventId, DECLINED);
  assert.equal(await shownSeats(eventId), 1);
  await settleDuePayments(t.pool);
  assert.equal(await shownSeats(eventId), 2);
});

test('X-02-03b: a edição espera a trava e conta a compra que veio antes', async () => {
  const key = await createPublishedEvent(t.pool, { capacity: 5 });
  const current = (await getOnSale(t.pool, key.eventId)) as EventInput;
  let results: Promise<unknown[]> | undefined;
  await withTransaction(t.pool, async (client) => {
    await lockEvent(client, key.eventId);
    // Na fila da trava: duas compras e, depois delas, a redução para 1.
    const first = buy(key.eventId);
    await waitForBlocked(t.pool, 1);
    const second = buy(key.eventId);
    await waitForBlocked(t.pool, 2);
    results = Promise.all([first, second, updateEvent(t.pool, key, { ...current, capacity: 1 })]);
    await waitForBlocked(t.pool, 3);
  });
  const [, , edited] = (await results) ?? [];
  assert.equal(edited, 'capacity_below_occupied');
  assert.equal(await countOccupied(t.pool, key.eventId), 2);
});

test('X-02-03b: reduzir a lotação durante as compras nunca deixa ocupadas > lotação', async () => {
  for (let round = 0; round < 10; round++) {
    const key = await createPublishedEvent(t.pool, { capacity: 10 });
    const current = (await getOnSale(t.pool, key.eventId)) as EventInput;
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        i % 4 === 3
          ? updateEvent(t.pool, key, { ...current, capacity: 10 - Math.floor(i / 2) })
          : buy(key.eventId),
      ),
    );
    const occupied = await countOccupied(t.pool, key.eventId);
    const capacity = (await getOnSale(t.pool, key.eventId))?.capacity ?? 0;
    assert.ok(occupied <= capacity, `rodada ${round}: ${occupied} > ${capacity}`);
  }
});

test('X-02-03c: o preço novo vale só para as compras seguintes', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { priceCents: 10_000 });
  const first = await buy(eventId);
  assert.equal((await edit(eventId, { price: '150,00' })).statusCode, 303);
  const second = await buy(eventId);
  assert.ok(first.ok && second.ok);
  await settleDuePayments(t.pool);
  assert.equal((await findTicket(t.pool, first.ticket.id))?.priceCents, 10_000);
  assert.equal((await findTicket(t.pool, second.ticket.id))?.priceCents, 15_000);
});
