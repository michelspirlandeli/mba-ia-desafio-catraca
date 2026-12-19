import { type Pool, withTransaction } from '../db/pool.ts';
import { eventState, lockEvent, type OwnedEventKey } from '../events/events.ts';

export type CancelResult = 'cancelled' | 'already_cancelled' | 'not_published' | 'not_found';

/**
 * Cancela o evento e todos os seus ingressos em uma transação só: confirmados são
 * estornados, pendentes são cancelados e recusados ficam como estão. A trava do evento
 * põe em fila compras, respostas do gateway e check-ins: o que veio antes é alcançado
 * aqui, o que vem depois encontra o evento cancelado.
 */
export function cancelEvent(
  pool: Pool,
  { eventId, organizerId }: OwnedEventKey,
): Promise<CancelResult> {
  return withTransaction<CancelResult>(pool, async (client) => {
    const event = await lockEvent(client, eventId);
    if (event?.organizerId !== organizerId) return 'not_found';
    const state = eventState(event);
    if (state === 'cancelled') return 'already_cancelled';
    if (state === 'draft') return 'not_published';

    await client.query('UPDATE events SET cancelled_at = clock_timestamp() WHERE id = $1', [
      eventId,
    ]);
    // `checked_in_at` fica no ingresso estornado, como registro da entrada.
    await client.query(
      `UPDATE tickets
       SET status = CASE status WHEN 'confirmed' THEN 'refunded' ELSE 'cancelled' END
       WHERE event_id = $1 AND status IN ('confirmed', 'pending')`,
      [eventId],
    );
    return 'cancelled';
  });
}
