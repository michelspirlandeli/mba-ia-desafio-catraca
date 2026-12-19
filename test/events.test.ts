import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { withTransaction } from '../src/db/pool.ts';
import { SEED_USERS } from '../src/db/seed.ts';
import {
  createEvent,
  eventState,
  findOwnedEvent,
  getOnSale,
  listOnSale,
  listOwnedEvents,
  lockEvent,
  publishEvent,
  updateEvent,
} from '../src/events/events.ts';
import type { EventInput } from '../src/events/input.ts';
import { newId } from '../src/ids.ts';
import { createTestApp, type TestApp } from './helpers.ts';

let t: TestApp;
let organizerId: string;
let otherId: string;

const input: EventInput = {
  name: 'Show',
  startsAt: new Date('2099-12-05T21:00:00-03:00'),
  venue: 'Bar',
  capacity: 2,
  priceCents: 10_000,
};
const changed: EventInput = {
  name: 'Outro show',
  startsAt: new Date('2099-12-06T20:00:00-03:00'),
  venue: 'Praça',
  capacity: 3,
  priceCents: 12_345,
};

async function userId(email: string): Promise<string> {
  const { rows } = await t.pool.query('SELECT id FROM users WHERE email = $1', [email]);
  return rows[0].id;
}

before(async () => {
  t = await createTestApp();
  organizerId = await userId(SEED_USERS.organizerA.email);
  otherId = await userId(SEED_USERS.organizerB.email);
});
after(() => t.close());

const create = () => createEvent(t.pool, organizerId, input);
const cancel = (id: string) =>
  t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [id]);

async function current(eventId: string) {
  const event = await findOwnedEvent(t.pool, organizerId, eventId);
  assert.ok(event);
  return event;
}

test('AC1: o evento nasce rascunho com os dados informados', async () => {
  const id = await create();
  const event = await current(id);
  assert.equal(eventState(event), 'draft');
  assert.deepEqual(event, { ...input, id, organizerId, publishedAt: null, cancelledAt: null });
});

test('AC3: só o publicado e não cancelado está à venda, por data', async () => {
  const draft = await create();
  const later = await createEvent(t.pool, organizerId, changed);
  const sooner = await create();
  const cancelled = await create();
  for (const eventId of [later, sooner, cancelled]) {
    assert.equal(await publishEvent(t.pool, { eventId, organizerId }), 'ok');
  }
  await cancel(cancelled);

  assert.deepEqual(
    (await listOnSale(t.pool)).map(({ id }) => id),
    [sooner, later],
  );
  assert.equal((await getOnSale(t.pool, sooner))?.id, sooner);
  assert.equal(await getOnSale(t.pool, draft), null);
  assert.equal(await getOnSale(t.pool, cancelled), null);
});

test('AC4: publicado continua editável, e publicar de novo não muda nada', async () => {
  const key = { eventId: await create(), organizerId };
  await publishEvent(t.pool, key);
  const { publishedAt } = await current(key.eventId);
  assert.ok(publishedAt);

  assert.equal(await updateEvent(t.pool, key, changed), 'ok');
  assert.equal(await publishEvent(t.pool, key), 'ok');
  assert.deepEqual(await current(key.eventId), {
    ...changed,
    id: key.eventId,
    organizerId,
    publishedAt,
    cancelledAt: null,
  });
});

test('AC5: cancelado rejeita editar e publicar, tenha sido publicado ou não', async () => {
  for (const published of [true, false]) {
    const key = { eventId: await create(), organizerId };
    if (published) await publishEvent(t.pool, key);
    await cancel(key.eventId);
    const before = await current(key.eventId);
    assert.equal(eventState(before), 'cancelled');

    assert.equal(await updateEvent(t.pool, key, changed), 'cancelled');
    assert.equal(await publishEvent(t.pool, key), 'cancelled');
    assert.deepEqual(await current(key.eventId), before);
  }
});

test('AC5: edição e publicação esperam a trava e enxergam o cancelamento', async () => {
  const key = { eventId: await create(), organizerId };
  const before = await current(key.eventId);
  let pending: Promise<string[]> | undefined;

  await withTransaction(t.pool, async (client) => {
    assert.equal((await lockEvent(client, key.eventId))?.id, key.eventId);
    pending = Promise.all([updateEvent(t.pool, key, changed), publishEvent(t.pool, key)]);
    const deadline = Date.now() + 5000;
    for (let waiting = 0; waiting < 2; ) {
      assert.ok(Date.now() < deadline, 'editar e publicar não esperaram a trava');
      const { rows } = await t.pool.query(
        `SELECT count(*)::int AS total FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      waiting = rows[0].total;
    }
    await client.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [key.eventId]);
  });

  assert.deepEqual(await pending, ['cancelled', 'cancelled']);
  const { cancelledAt, ...data } = await current(key.eventId);
  assert.ok(cancelledAt);
  assert.deepEqual({ ...data, cancelledAt: null }, before);
});

test('X-01-02: outro organizador não encontra nem altera o evento', async () => {
  const eventId = await create();
  const before = await current(eventId);
  const key = { eventId, organizerId: otherId };

  assert.equal(await findOwnedEvent(t.pool, otherId, eventId), null);
  assert.deepEqual(await listOwnedEvents(t.pool, otherId), []);
  assert.equal(await updateEvent(t.pool, key, changed), 'not_found');
  assert.equal(await publishEvent(t.pool, key), 'not_found');
  assert.deepEqual(await current(eventId), before);
});

test('id inexistente ou malformado não encontra nada', async () => {
  for (const eventId of [newId('evt'), 'abc', '', 'evt_\0', newId('usr')]) {
    assert.equal(await getOnSale(t.pool, eventId), null);
    assert.equal(await findOwnedEvent(t.pool, organizerId, eventId), null);
    assert.equal(await publishEvent(t.pool, { eventId, organizerId }), 'not_found');
  }
});

test('a última data do campo vai e volta do banco', async () => {
  const startsAt = new Date('9999-12-31T23:59:00-03:00');
  const id = await createEvent(t.pool, organizerId, { ...input, startsAt });
  assert.equal((await current(id)).startsAt.getTime(), startsAt.getTime());
});
