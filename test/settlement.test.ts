import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { withTransaction } from '../src/db/pool.ts';
import { lockEvent } from '../src/events/events.ts';
import { settleDuePayments, startPaymentWorker } from '../src/payments/worker.ts';
import { purchaseTicket } from '../src/tickets/purchase.ts';
import { countOccupied } from '../src/tickets/seats.ts';
import { findTicket } from '../src/tickets/tickets.ts';
import { createPublishedEvent, createTestApp, type TestApp, waitForBlocked } from './helpers.ts';

const APPROVED = '4000000000000001';
const DECLINED = '4000000000000002';

let t: TestApp;
const errorLog = mock.method(console, 'error', () => {});

before(async () => {
  // Escala zero: a resposta vence na hora e só é aplicada quando o teste manda.
  t = await createTestApp({ gatewayDelayScale: 0 });
});
beforeEach(async () => {
  await t.pool.query('DELETE FROM payment_requests');
  errorLog.mock.resetCalls();
});
after(() => t.close());

async function buy(eventId: string, cardNumber = APPROVED, gatewayDelayScale = 0) {
  const result = await purchaseTicket(
    t.pool,
    { gatewayDelayScale },
    { eventId, channel: 'partner', buyerEmail: 'cliente@parceiro.test', cardNumber },
  );
  assert.ok(result.ok);
  return result.ticket.id;
}
const statusOf = async (ticketId: string) => (await findTicket(t.pool, ticketId))?.status;

async function waitForStatus(ticketId: string, status: string) {
  const deadline = Date.now() + 5_000;
  while ((await statusOf(ticketId)) !== status) {
    assert.ok(Date.now() < deadline, `${ticketId} não ficou ${status}`);
    await sleep(20);
  }
}

test('AC4: aprovação confirma, e recusa libera a vaga', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 2 });
  const approved = await buy(eventId, APPROVED);
  const declined = await buy(eventId, DECLINED);
  assert.equal(await countOccupied(t.pool, eventId), 2);

  assert.equal(await settleDuePayments(t.pool), 2);
  assert.equal(await statusOf(approved), 'confirmed');
  assert.equal(await statusOf(declined), 'declined');
  assert.equal(await countOccupied(t.pool, eventId), 1);
  await buy(eventId);
});

test('AC4: a resposta que ainda não venceu não é aplicada', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const ticketId = await buy(eventId, APPROVED, 1);
  assert.equal(await settleDuePayments(t.pool), 0);
  assert.equal(await statusOf(ticketId), 'pending');
});

test('AC6: a resposta não altera ingresso que já saiu de pendente', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 10 });
  for (const card of [APPROVED, DECLINED]) {
    for (const status of ['cancelled', 'refunded', 'declined', 'confirmed']) {
      const ticketId = await buy(eventId, card);
      await t.pool.query('UPDATE tickets SET status = $2 WHERE id = $1', [ticketId, status]);
      assert.equal(await settleDuePayments(t.pool), 1);
      assert.equal(await statusOf(ticketId), status);
      assert.equal(await settleDuePayments(t.pool), 0);
    }
  }
});

test('AC6: execuções concorrentes liquidam cada resposta uma única vez', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 20 });
  for (let i = 0; i < 20; i++) await buy(eventId);
  const settled = await Promise.all(Array.from({ length: 4 }, () => settleDuePayments(t.pool)));
  assert.equal(
    settled.reduce((sum, count) => sum + count, 0),
    20,
  );
  const { rows } = await t.pool.query(
    `SELECT count(*)::int AS total FROM tickets WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId],
  );
  assert.equal(rows[0].total, 20);
});

test('AC6: a resposta espera a trava do evento e enxerga o que ela gravou', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const ticketId = await buy(eventId);
  let pending: Promise<number> | undefined;
  await withTransaction(t.pool, async (client) => {
    await lockEvent(client, eventId);
    pending = settleDuePayments(t.pool);
    await waitForBlocked(t.pool, 1);
    await client.query(`UPDATE tickets SET status = 'cancelled' WHERE id = $1`, [ticketId]);
  });
  assert.equal(await pending, 1);
  assert.equal(await statusOf(ticketId), 'cancelled');
  assert.equal(errorLog.mock.callCount(), 0);
});

test('a resposta com erro não prende as outras, nem do mesmo evento', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 3 });
  const broken = await buy(eventId);
  const healthy = [await buy(eventId), await buy(eventId, DECLINED)] as const;
  await t.pool.query(`
    CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN RAISE EXCEPTION 'defeito proposital'; END $$;
    CREATE TRIGGER fail BEFORE UPDATE ON tickets FOR EACH ROW
      WHEN (OLD.id = '${broken}') EXECUTE FUNCTION fail()`);
  try {
    assert.equal(await settleDuePayments(t.pool), 2);
    assert.equal(await statusOf(broken), 'pending');
    assert.equal(await statusOf(healthy[0]), 'confirmed');
    assert.equal(await statusOf(healthy[1]), 'declined');
    assert.match(String(errorLog.mock.calls[0]?.arguments[0]), /defeito proposital/);
  } finally {
    await t.pool.query('DROP FUNCTION fail CASCADE');
  }
  assert.equal(await settleDuePayments(t.pool), 1);
  assert.equal(await statusOf(broken), 'confirmed');
});

test('um evento travado não prende as respostas dos outros', async () => {
  const locked = await createPublishedEvent(t.pool, { capacity: 10 });
  const free = await createPublishedEvent(t.pool);
  const late = [await buy(locked.eventId), await buy(locked.eventId), await buy(locked.eventId)];
  const onTime = await buy(free.eventId);
  await withTransaction(t.pool, async (client) => {
    await lockEvent(client, locked.eventId);
    assert.equal(await settleDuePayments(t.pool), 1);
    assert.equal(await statusOf(onTime), 'confirmed');
  });
  // Desistiu do evento na primeira espera, em vez de esperar por cada resposta.
  assert.equal(errorLog.mock.callCount(), 1);
  assert.equal(await settleDuePayments(t.pool), 3);
  for (const ticketId of late) assert.equal(await statusOf(ticketId), 'confirmed');
});

test('compras e respostas disputando os mesmos eventos não dão deadlock nem excesso', async () => {
  const events = await Promise.all(
    [5, 5, 5].map((capacity) => createPublishedEvent(t.pool, { capacity })),
  );
  let buying = true;
  const settling = [0, 1].map(async () => {
    while (buying) await settleDuePayments(t.pool);
  });
  const results = await Promise.all(
    events.flatMap(({ eventId }) =>
      Array.from({ length: 30 }, (_, i) =>
        purchaseTicket(t.pool, t.config, {
          eventId,
          channel: 'partner',
          buyerEmail: 'cliente@parceiro.test',
          cardNumber: i % 2 ? APPROVED : DECLINED,
        }),
      ),
    ),
  );
  buying = false;
  await Promise.all(settling);
  await settleDuePayments(t.pool);

  assert.equal(errorLog.mock.callCount(), 0);
  const { rows } = await t.pool.query(
    `SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'pending')::int AS pending
     FROM tickets WHERE event_id = ANY ($1)`,
    [events.map(({ eventId }) => eventId)],
  );
  assert.equal(rows[0].total, results.filter(({ ok }) => ok).length);
  assert.equal(rows[0].pending, 0);
  for (const { eventId } of events) assert.ok((await countOccupied(t.pool, eventId)) <= 5);
});

test('AC6: o laço aplica o que já estava na fila e sobrevive a erro do banco', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
  const beforeStart = await buy(eventId);
  const worker = startPaymentWorker(t.pool);
  try {
    await waitForStatus(beforeStart, 'confirmed');

    const afterError = await buy(eventId, APPROVED, 0.15);
    await t.pool.query('ALTER TABLE payment_requests RENAME TO hidden');
    await sleep(500);
    assert.equal(errorLog.mock.callCount(), 1);
    await t.pool.query('ALTER TABLE hidden RENAME TO payment_requests');
    await waitForStatus(afterError, 'confirmed');
  } finally {
    await worker.stop();
  }
  const afterStop = await buy(eventId);
  await sleep(300);
  assert.equal(await statusOf(afterStop), 'pending');
});
