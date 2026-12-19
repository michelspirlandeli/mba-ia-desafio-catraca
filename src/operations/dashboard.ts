import type { Db } from '../db/pool.ts';
import type { EventRecord } from '../events/events.ts';
import { availableSeats } from '../tickets/seats.ts';

export type Dashboard = {
  confirmed: number;
  pending: number;
  checkIns: number;
  availableSeats: number;
  revenueCents: number;
  refunded: number;
};

/**
 * Números do evento, somando os dois canais. Uma consulta só, para serem todos do
 * mesmo instante. A receita é o valor pago em cada ingresso, não o preço atual.
 */
export async function getDashboard(
  db: Db,
  event: Pick<EventRecord, 'id' | 'capacity' | 'cancelledAt'>,
): Promise<Dashboard> {
  // A soma passa do limite de integer, mas não do inteiro exato de um float8.
  const { rows } = await db.query<Omit<Dashboard, 'availableSeats'>>(
    `SELECT
       count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
       count(*) FILTER (WHERE status = 'pending')::int AS pending,
       count(checked_in_at) FILTER (WHERE status = 'confirmed')::int AS "checkIns",
       coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::float8 AS "revenueCents",
       count(*) FILTER (WHERE status = 'refunded')::int AS refunded
     FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const totals = rows[0] as Omit<Dashboard, 'availableSeats'>;
  return { ...totals, availableSeats: availableSeats(event, totals.pending + totals.confirmed) };
}
