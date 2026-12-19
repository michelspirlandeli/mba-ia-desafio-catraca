import type { Db } from '../db/pool.ts';
import type { EventRecord } from '../events/events.ts';

/** Vagas ocupadas (pendentes + confirmados) de cada evento. Quem não está no mapa tem zero. */
export async function countOccupiedByEvent(db: Db, eventIds: string[]) {
  const { rows } = await db.query<{ eventId: string; occupied: number }>(
    `SELECT event_id AS "eventId", count(*)::int AS occupied FROM tickets
     WHERE event_id = ANY ($1) AND status IN ('pending', 'confirmed')
     GROUP BY event_id`,
    [eventIds],
  );
  return new Map(rows.map(({ eventId, occupied }) => [eventId, occupied]));
}

/** Para decidir com base no resultado, chame depois de `lockEvent`, na mesma transação. */
export async function countOccupied(db: Db, eventId: string): Promise<number> {
  return (await countOccupiedByEvent(db, [eventId])).get(eventId) ?? 0;
}

export function availableSeats(
  event: Pick<EventRecord, 'capacity' | 'cancelledAt'>,
  occupied: number,
): number {
  // Evento e contagem lidos sem trava podem ser de instantes diferentes: nunca negativo.
  return event.cancelledAt ? 0 : Math.max(0, event.capacity - occupied);
}
