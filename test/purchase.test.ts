import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createPool, withTransaction } from '../src/db/pool.ts';
import { SEED_USERS } from '../src/db/seed.ts';
import { createEvent, lockEvent } from '../src/events/events.ts';
import { newId } from '../src/ids.ts';
import { insertPendingTicket, purchaseTicket } from '../src/tickets/purchase.ts';
import { availableSeats, countOccupied } from '../src/tickets/seats.ts';
import { findTicket, listTicketsByUser } from '../src/tickets/tickets.ts';
import { createPublishedEvent, createTestApp, type TestApp, userIdByEmail } from './helpers.ts';

const APPROVED_CARD = '4000000000000001';

let t: TestApp;
before(async () => {
  t = await createTestApp();
});
after(() => t.close());

const buy = (eventId: string, cardNumber = APPROVED_CARD, pool = t.pool) =>
  purchaseTicket(pool, t.config, {
    eventId,
    channel: 'partner',
    buyerEmail: 'cliente@parceiro.test',
    cardNumber,
  });

async function ticketsOf(eventId: string) {
  return (await t.pool.query('SELECT * FROM tickets WHERE event_id = $1', [eventId])).rows;
}

test('AC1: a compra cria um ingresso pendente, com código e preço, sem esperar o gateway', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { priceCents: 12_345 });
  const result = await buy(eventId);
  assert.ok(result.ok);
  const { ticket } = result;
  assert.equal(ticket.status, 'pending');
  assert.equal(ticket.eventId, eventId);
  assert.equal(ticket.priceCents, 12_345);
  assert.match(ticket.code, /^[A-Z2-9]{8}$/);
  assert.deepEqual(await findTicket(t.pool, ticket.id), ticket);
  assert.equal((await ticketsOf(eventId)).length, 1);

  // A resposta ficou agendada para depois, na faixa do cartão.
  const { rows } = await t.pool.query(
    `SELECT approved, settled_at,
            extract(epoch FROM respond_at - tickets.created_at)::float AS delay
     FROM payment_requests JOIN tickets ON tickets.id = ticket_id WHERE ticket_id = $1`,
    [ticket.id],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].approved, true);
  assert.equal(rows[0].settled_at, null);
  assert.ok(rows[0].delay >= 2 && rows[0].delay <= 4.6, `${rows[0].delay} s`);
});

test('AC1: código repetido é sorteado de novo, na mesma transação', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const first = await buy(eventId);
  assert.ok(first.ok);
  const codes = [first.ticket.code, first.ticket.code, 'NQVQCQDE'];
  const second = await withTransaction(t.pool, (client) =>
    insertPendingTicket(
      client,
      { eventId, channel: 'partner', buyerEmail: 'x@y.test' },
      100,
      () => codes.shift() as string,
    ),
  );
  assert.equal(second.code, 'NQVQCQDE');
  assert.equal((await ticketsOf(eventId)).length, 2);
});

test('AC2: pendentes e confirmados ocupam vaga, os outros status não', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { capacity: 2 });
  const first = await buy(eventId);
  const second = await buy(eventId);
  assert.ok(first.ok && second.ok);
  await t.pool.query(`UPDATE tickets SET status = 'confirmed' WHERE id = $1`, [first.ticket.id]);
  assert.equal(await countOccupied(t.pool, eventId), 2);
  assert.deepEqual(await buy(eventId), { ok: false, reason: 'sold_out' });
  assert.equal((await ticketsOf(eventId)).length, 2);

  for (const status of ['declined', 'cancelled', 'refunded']) {
    await t.pool.query('UPDATE tickets SET status = $2 WHERE id = $1', [second.ticket.id, status]);
    assert.equal(await countOccupied(t.pool, eventId), 1, status);
  }
  assert.ok((await buy(eventId)).ok);
  assert.deepEqual(await buy(eventId), { ok: false, reason: 'sold_out' });
});

test('AC2: as vagas disponíveis nunca são negativas e somem no cancelamento', () => {
  assert.equal(availableSeats({ capacity: 5, cancelledAt: null }, 2), 3);
  assert.equal(availableSeats({ capacity: 5, cancelledAt: null }, 6), 0);
  assert.equal(availableSeats({ capacity: 5, cancelledAt: new Date() }, 0), 0);
});

test('AC3: 30 compras simultâneas em lotação 5 dão 5 vendas, em 12 eventos novos', async () => {
  // Dois pools, como em dois processos.
  const otherPool = createPool(t.config.databaseUrl);
  try {
    for (let round = 0; round < 12; round++) {
      const { eventId } = await createPublishedEvent(t.pool, { capacity: 5 });
      const results = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          buy(eventId, APPROVED_CARD, i % 2 ? t.pool : otherPool),
        ),
      );
      const refused = results.filter((result) => !result.ok);
      assert.equal(refused.length, 25, `rodada ${round}`);
      assert.ok(refused.every((result) => !result.ok && result.reason === 'sold_out'));
      const rows = await ticketsOf(eventId);
      assert.equal(rows.length, 5, `rodada ${round}`);
      assert.equal(new Set(rows.map((row) => row.code)).size, 5);
    }
  } finally {
    await otherPool.end();
  }
});

test('AC3: a compra em um evento não espera a trava de outro', async () => {
  const busy = await createPublishedEvent(t.pool);
  const free = await createPublishedEvent(t.pool);
  await withTransaction(t.pool, async (client) => {
    await lockEvent(client, busy.eventId);
    assert.ok((await buy(free.eventId)).ok);
  });
});

test('AC5: cartão sem exatamente 16 dígitos é rejeitado antes de tudo', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const invalid = [
    '',
    '400000000000001',
    '40000000000000001',
    '400000000000000a',
    '4000 0000 0000 0001',
    ' 4000000000000001',
    '4000000000000001\n',
    '٤٠٠٠٠٠٠٠٠٠٠٠٠٠٠١',
  ];
  for (const card of invalid) {
    assert.deepEqual(await buy(eventId, card), { ok: false, reason: 'invalid_card' }, card);
  }
  assert.deepEqual(await buy('inexistente', '1'), { ok: false, reason: 'invalid_card' });
  assert.deepEqual(await ticketsOf(eventId), []);
});

test('AC5: o número do cartão não é gravado em lugar nenhum', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const card = '4929384756100001';
  assert.ok((await buy(eventId, card)).ok);
  const { rows } = await t.pool.query(
    `SELECT tickets::text || payment_requests::text AS content
     FROM tickets JOIN payment_requests ON ticket_id = id WHERE event_id = $1`,
    [eventId],
  );
  assert.equal(rows.length, 1);
  assert.ok(!rows[0].content.includes(card));
});

test('X-01-03: a compra web pertence ao usuário e a de parceiro não tem usuário', async () => {
  const { eventId } = await createPublishedEvent(t.pool, { name: 'Show', capacity: 3 });
  const { email } = SEED_USERS.participant;
  const buyerUserId = await userIdByEmail(t.pool, email);
  const web = () =>
    purchaseTicket(t.pool, t.config, {
      eventId,
      channel: 'web',
      buyerUserId,
      buyerEmail: email,
      cardNumber: APPROVED_CARD,
    });
  const first = await web();
  const partner = await buy(eventId);
  const last = await web();
  assert.ok(first.ok && partner.ok && last.ok);
  assert.equal(first.ticket.buyerUserId, buyerUserId);
  assert.equal(first.ticket.buyerEmail, email);
  assert.equal(first.ticket.channel, 'web');
  assert.equal(partner.ticket.buyerUserId, null);
  assert.equal(partner.ticket.channel, 'partner');

  const event = { eventName: 'Show', eventStartsAt: new Date('2099-12-05T21:00:00-03:00') };
  assert.deepEqual(await listTicketsByUser(t.pool, buyerUserId), [
    { ...last.ticket, ...event },
    { ...first.ticket, ...event },
  ]);
  const other = await userIdByEmail(t.pool, SEED_USERS.organizerB.email);
  assert.deepEqual(await listTicketsByUser(t.pool, other), []);
});

test('X-02-03a: só evento publicado e não cancelado vende', async () => {
  const { eventId, organizerId } = await createPublishedEvent(t.pool);
  const draft = await createEvent(t.pool, organizerId, {
    name: 'Rascunho',
    startsAt: new Date('2099-12-05T21:00:00-03:00'),
    venue: 'Bar',
    capacity: 2,
    priceCents: 100,
  });
  const cancelled = await createPublishedEvent(t.pool);
  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [cancelled.eventId]);

  for (const id of [draft, cancelled.eventId, newId('evt'), 'abc', '', 'evt_\0']) {
    assert.deepEqual(await buy(id), { ok: false, reason: 'event_not_available' }, id);
  }
  assert.deepEqual(await ticketsOf(draft), []);
  assert.deepEqual(await ticketsOf(cancelled.eventId), []);
  assert.ok((await buy(eventId)).ok);
});

test('consulta de ingresso inexistente ou com id malformado devolve null', async () => {
  for (const id of [newId('tkt'), newId('evt'), 'abc', '', 'tkt_\0']) {
    assert.equal(await findTicket(t.pool, id), null);
  }
});

test('o banco recusa canal sem o usuário certo e check-in fora de confirmado ou estornado', async () => {
  const { eventId } = await createPublishedEvent(t.pool);
  const result = await buy(eventId);
  assert.ok(result.ok);
  for (const change of [`channel = 'web'`, `status = 'used'`, 'checked_in_at = now()']) {
    await assert.rejects(
      t.pool.query(`UPDATE tickets SET ${change} WHERE id = $1`, [result.ticket.id]),
      /check constraint/,
    );
  }
});
