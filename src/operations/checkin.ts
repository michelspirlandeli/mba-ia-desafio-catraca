import { type Pool, withTransaction } from '../db/pool.ts';
import { lockEvent, type OwnedEventKey } from '../events/events.ts';
import type { Ticket } from '../tickets/tickets.ts';

export type CheckInResult =
  'invalid_ticket' | 'event_cancelled' | 'not_confirmed' | 'already_used' | 'admitted';

export const CHECK_IN_MESSAGES: Record<CheckInResult, string> = {
  invalid_ticket: 'Ingresso inválido para este evento',
  event_cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  already_used: 'Ingresso já utilizado',
  admitted: 'Entrada liberada',
};

/**
 * Registra a entrada ou devolve o primeiro impedimento, na ordem de precedência do
 * produto. Null se o evento não é do organizador. A trava do evento põe em fila os
 * check-ins do mesmo código: só o primeiro entra.
 */
export function checkIn(
  pool: Pool,
  { eventId, organizerId, code }: OwnedEventKey & { code: string },
): Promise<CheckInResult | null> {
  return withTransaction<CheckInResult | null>(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (event?.organizerId !== organizerId) return null;

    const { rows } = await client.query<Pick<Ticket, 'id' | 'status' | 'checkedInAt'>>(
      `SELECT id, status, checked_in_at AS "checkedInAt" FROM tickets
       WHERE event_id = $1 AND code = $2`,
      [eventId, code.trim().toUpperCase()],
    );
    const ticket = rows[0];
    if (!ticket) return 'invalid_ticket';
    if (event.cancelledAt) return 'event_cancelled';
    if (ticket.status !== 'confirmed') return 'not_confirmed';
    if (ticket.checkedInAt) return 'already_used';

    await client.query('UPDATE tickets SET checked_in_at = clock_timestamp() WHERE id = $1', [
      ticket.id,
    ]);
    return 'admitted';
  });
}
