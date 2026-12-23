import type { FastifyInstance } from 'fastify';
import { requireRole } from '../accounts/guard.ts';
import type { User } from '../accounts/session.ts';
import type { AppContext } from '../app.ts';
import { getOnSale } from '../events/events.ts';
import { renderEventPage } from '../events/storefront-routes.ts';
import { formField } from '../http/form.ts';
import type { EventWithSeats } from '../tickets/on-sale.ts';
import { purchaseTicket } from '../tickets/purchase.ts';
import { availableSeats, countOccupied } from '../tickets/seats.ts';
import { purchaseSection } from './purchase-section.ts';

type EventParams = { Params: { id: string } };

export function registerPurchaseRoutes(app: FastifyInstance, { pool, config }: AppContext): void {
  const participantOnly = { preHandler: requireRole('participant') };

  async function findEvent(eventId: string): Promise<EventWithSeats | null> {
    const event = await getOnSale(pool, eventId);
    if (!event) return null;
    const seats = availableSeats(event, await countOccupied(pool, event.id));
    return { ...event, availableSeats: seats };
  }

  app.get<EventParams>('/eventos/:id', async (request, reply) => {
    const event = await findEvent(request.params.id);
    if (!event) return reply.callNotFound();
    return renderEventPage(reply, request, {
      event,
      purchase: purchaseSection(request.user, event),
    });
  });

  app.post<EventParams>('/eventos/:id/comprar', participantOnly, async (request, reply) => {
    // `requireRole` já barrou quem não tem sessão de participante.
    const user = request.user as User;
    const result = await purchaseTicket(pool, config, {
      eventId: request.params.id,
      channel: 'web',
      buyerUserId: user.id,
      buyerEmail: user.email,
      cardNumber: formField(request.body, 'cardNumber').trim(),
    });
    if (result.ok) return reply.redirect('/meus-ingressos', 303);

    const event =
      result.reason === 'event_not_available' ? null : await findEvent(request.params.id);
    if (!event) return reply.callNotFound();
    if (result.reason === 'sold_out') {
      // A resposta descreve a tentativa, mesmo que uma vaga tenha voltado desde então.
      const soldOut = { ...event, availableSeats: 0 };
      const purchase = purchaseSection(user, soldOut);
      return renderEventPage(reply, request, { event: soldOut, purchase, status: 409 });
    }
    const error = 'Informe um número de cartão com 16 dígitos.';
    const purchase = purchaseSection(user, event, error);
    return renderEventPage(reply, request, { event, purchase, status: 422 });
  });
}
