import { type Db, type Pool, type PoolClient, withTransaction } from '../db/pool.ts';
import { isId, newId } from '../ids.ts';
import { countOccupied } from '../tickets/seats.ts';
import type { EventInput } from './input.ts';

export type EventRecord = EventInput & {
  id: string;
  organizerId: string;
  publishedAt: Date | null;
  cancelledAt: Date | null;
};
export type EventState = 'draft' | 'published' | 'cancelled';
export type OwnedEventKey = { eventId: string; organizerId: string };
export type ChangeResult = 'ok' | 'not_found' | 'cancelled';
export type UpdateResult = ChangeResult | 'capacity_below_occupied';

const COLUMNS = `id, organizer_id AS "organizerId", name, starts_at AS "startsAt", venue, capacity,
  price_cents AS "priceCents", published_at AS "publishedAt", cancelled_at AS "cancelledAt"`;
const ON_SALE = 'published_at IS NOT NULL AND cancelled_at IS NULL';

export function eventState(event: EventRecord): EventState {
  if (event.cancelledAt) return 'cancelled';
  return event.publishedAt ? 'published' : 'draft';
}

/**
 * Trava a linha do evento até o fim da transação e devolve o estado atual. É o
 * ponto de serialização de toda operação sobre o evento e seus ingressos.
 */
export async function lockEvent(client: PoolClient, eventId: string): Promise<EventRecord | null> {
  if (!isId('evt', eventId)) return null;
  const { rows } = await client.query<EventRecord>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
    [eventId],
  );
  return rows[0] ?? null;
}

/** Cria um rascunho e devolve o id. */
export async function createEvent(db: Db, organizerId: string, input: EventInput): Promise<string> {
  const id = newId('evt');
  await db.query(
    `INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, organizerId, input.name, input.startsAt, input.venue, input.capacity, input.priceCents],
  );
  return id;
}

/** Executa a mudança sob a trava, só se o evento é do organizador e não foi cancelado. */
function changeEvent<Result>(
  pool: Pool,
  { eventId, organizerId }: OwnedEventKey,
  change: (client: PoolClient) => Promise<Result>,
): Promise<Result | ChangeResult> {
  return withTransaction<Result | ChangeResult>(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (event?.organizerId !== organizerId) return 'not_found';
    if (event.cancelledAt) return 'cancelled';
    return change(client);
  });
}

/** Recusa lotação menor que as vagas ocupadas, contadas sob a trava. */
export function updateEvent(
  pool: Pool,
  key: OwnedEventKey,
  input: EventInput,
): Promise<UpdateResult> {
  return changeEvent<UpdateResult>(pool, key, async (client) => {
    if (input.capacity < (await countOccupied(client, key.eventId))) {
      return 'capacity_below_occupied';
    }
    await client.query(
      `UPDATE events
       SET name = $2, starts_at = $3, venue = $4, capacity = $5, price_cents = $6
       WHERE id = $1`,
      [key.eventId, input.name, input.startsAt, input.venue, input.capacity, input.priceCents],
    );
    return 'ok';
  });
}

/** Publicar o já publicado não muda nada. */
export function publishEvent(pool: Pool, key: OwnedEventKey): Promise<ChangeResult> {
  return changeEvent<ChangeResult>(pool, key, async (client) => {
    await client.query(
      'UPDATE events SET published_at = clock_timestamp() WHERE id = $1 AND published_at IS NULL',
      [key.eventId],
    );
    return 'ok';
  });
}

/** À venda: publicado e não cancelado. */
export async function listOnSale(db: Db): Promise<EventRecord[]> {
  const { rows } = await db.query<EventRecord>(
    `SELECT ${COLUMNS} FROM events WHERE ${ON_SALE} ORDER BY starts_at, id`,
  );
  return rows;
}

export async function getOnSale(db: Db, eventId: string): Promise<EventRecord | null> {
  if (!isId('evt', eventId)) return null;
  const { rows } = await db.query<EventRecord>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND ${ON_SALE}`,
    [eventId],
  );
  return rows[0] ?? null;
}

export async function listOwnedEvents(db: Db, organizerId: string): Promise<EventRecord[]> {
  const { rows } = await db.query<EventRecord>(
    `SELECT ${COLUMNS} FROM events WHERE organizer_id = $1 ORDER BY starts_at, id`,
    [organizerId],
  );
  return rows;
}

/** Null tanto para evento inexistente quanto para o de outro organizador. */
export async function findOwnedEvent(
  db: Db,
  organizerId: string,
  eventId: string,
): Promise<EventRecord | null> {
  if (!isId('evt', eventId)) return null;
  const { rows } = await db.query<EventRecord>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND organizer_id = $2`,
    [eventId, organizerId],
  );
  return rows[0] ?? null;
}
