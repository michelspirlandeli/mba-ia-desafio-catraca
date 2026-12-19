import type { Db } from '../db/pool.ts';
import { isId } from '../ids.ts';
import type { TicketStatus } from './status.ts';

export type TicketChannel = 'web' | 'partner';
export type Ticket = {
  id: string;
  eventId: string;
  code: string;
  status: TicketStatus;
  channel: TicketChannel;
  buyerUserId: string | null;
  buyerEmail: string;
  priceCents: number;
  checkedInAt: Date | null;
  createdAt: Date;
};
export type TicketWithEvent = Ticket & { eventName: string; eventStartsAt: Date };

export const TICKET_COLUMNS = `tickets.id, tickets.event_id AS "eventId", tickets.code,
  tickets.status, tickets.channel, tickets.buyer_user_id AS "buyerUserId",
  tickets.buyer_email AS "buyerEmail", tickets.price_cents AS "priceCents",
  tickets.checked_in_at AS "checkedInAt", tickets.created_at AS "createdAt"`;

export async function findTicket(db: Db, ticketId: string): Promise<Ticket | null> {
  if (!isId('tkt', ticketId)) return null;
  const { rows } = await db.query<Ticket>(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE id = $1`, [
    ticketId,
  ]);
  return rows[0] ?? null;
}

/** Ingressos do participante com o evento de cada um, mais recentes primeiro. */
export async function listTicketsByUser(db: Db, userId: string): Promise<TicketWithEvent[]> {
  const { rows } = await db.query<TicketWithEvent>(
    `SELECT ${TICKET_COLUMNS}, events.name AS "eventName", events.starts_at AS "eventStartsAt"
     FROM tickets JOIN events ON events.id = tickets.event_id
     WHERE tickets.buyer_user_id = $1
     ORDER BY tickets.created_at DESC, tickets.id`,
    [userId],
  );
  return rows;
}
