import type { Db } from '../db/pool.ts';
import { type EventRecord, listOnSale } from '../events/events.ts';
import { availableSeats, countOccupiedByEvent } from './seats.ts';

export type EventWithSeats = EventRecord & { availableSeats: number };

/** Eventos à venda, por data, com as vagas disponíveis de cada um. */
export async function listOnSaleWithSeats(db: Db): Promise<EventWithSeats[]> {
  const events = await listOnSale(db);
  const occupied = await countOccupiedByEvent(
    db,
    events.map(({ id }) => id),
  );
  return events.map((event) => ({
    ...event,
    availableSeats: availableSeats(event, occupied.get(event.id) ?? 0),
  }));
}
