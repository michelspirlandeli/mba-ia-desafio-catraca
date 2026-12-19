import type { Config } from '../config.ts';
import { type Pool, type PoolClient, withTransaction } from '../db/pool.ts';
import { eventState, lockEvent } from '../events/events.ts';
import { newId } from '../ids.ts';
import { simulateCharge } from '../payments/gateway.ts';
import { newTicketCode } from './code.ts';
import { countOccupied } from './seats.ts';
import { TICKET_COLUMNS, type Ticket } from './tickets.ts';

/** A configuração da aplicação serve; `random` existe para os testes. */
export type GatewayOptions = Pick<Config, 'gatewayDelayScale'> & { random?: () => number };

export type Purchase = { eventId: string; buyerEmail: string; cardNumber: string } & (
  | { channel: 'web'; buyerUserId: string }
  | { channel: 'partner'; buyerUserId?: null }
);
export type PurchaseRefusal = 'invalid_card' | 'event_not_available' | 'sold_out';
export type PurchaseResult = { ok: true; ticket: Ticket } | { ok: false; reason: PurchaseRefusal };

const CARD_NUMBER = /^[0-9]{16}$/;

/** Insere o ingresso pendente, sorteando outro código se o sorteado já existe. */
export async function insertPendingTicket(
  client: PoolClient,
  { eventId, channel, buyerUserId, buyerEmail }: Omit<Purchase, 'cardNumber'>,
  priceCents: number,
  nextCode: () => string = newTicketCode,
): Promise<Ticket> {
  for (;;) {
    const { rows } = await client.query<Ticket>(
      `INSERT INTO tickets
         (id, event_id, code, status, channel, buyer_user_id, buyer_email, price_cents)
       VALUES ($1, $2, $3, 'pending', $4, $5, $6, $7)
       ON CONFLICT (code) DO NOTHING
       RETURNING ${TICKET_COLUMNS}`,
      [newId('tkt'), eventId, nextCode(), channel, buyerUserId ?? null, buyerEmail, priceCents],
    );
    if (rows[0]) return rows[0];
  }
}

/**
 * Compra um ingresso, que nasce pendente, e enfileira a resposta do gateway sem
 * esperar por ela. A trava do evento põe em fila as compras do mesmo evento, em
 * qualquer processo: é o que impede vender além da lotação.
 */
export async function purchaseTicket(
  pool: Pool,
  { gatewayDelayScale, random }: GatewayOptions,
  purchase: Purchase,
): Promise<PurchaseResult> {
  if (!CARD_NUMBER.test(purchase.cardNumber)) return { ok: false, reason: 'invalid_card' };
  const { approved, delayMs } = simulateCharge(purchase.cardNumber, random);

  return withTransaction<PurchaseResult>(pool, async (client) => {
    const event = await lockEvent(client, purchase.eventId);
    if (!event || eventState(event) !== 'published') {
      return { ok: false, reason: 'event_not_available' };
    }
    // Comando separado da trava: assim enxerga o que a compra anterior gravou.
    if ((await countOccupied(client, event.id)) >= event.capacity) {
      return { ok: false, reason: 'sold_out' };
    }
    const ticket = await insertPendingTicket(client, purchase, event.priceCents);
    await client.query(
      `INSERT INTO payment_requests (ticket_id, approved, respond_at)
       VALUES ($1, $2, clock_timestamp() + make_interval(secs => $3))`,
      [ticket.id, approved, (delayMs * gatewayDelayScale) / 1000],
    );
    return { ok: true, ticket };
  });
}
