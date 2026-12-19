import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppContext } from '../app.ts';
import { formatDateTime, formatMoney } from '../format.ts';
import { type Html, html } from '../http/html.ts';
import { renderPage } from '../http/layout.ts';
import { type EventWithSeats, listOnSaleWithSeats } from '../tickets/on-sale.ts';
import { availableSeats, countOccupied } from '../tickets/seats.ts';
import { getOnSale } from './events.ts';

const eventDetails = (event: EventWithSeats): Html => html`<dl>
  <dt>Data</dt><dd>${formatDateTime(event.startsAt)}</dd>
  <dt>Local</dt><dd>${event.venue}</dd>
  <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
  <dt>Vagas disponíveis</dt><dd>${event.availableSeats}</dd>
</dl>`;

/** Página pública do evento à venda. `purchase` é o lugar da compra. */
export function renderEventPage(
  reply: FastifyReply,
  request: FastifyRequest,
  { event, purchase, status }: { event: EventWithSeats; purchase?: Html; status?: number },
): FastifyReply {
  return renderPage(reply, request, {
    title: event.name,
    status,
    body: html`${eventDetails(event)}
      ${purchase}
      <p><a href="/">Ver todos os eventos</a></p>`,
  });
}

export function registerStorefrontRoutes(app: FastifyInstance, { pool }: AppContext): void {
  app.get('/', async (request, reply) => {
    const events = await listOnSaleWithSeats(pool);
    return renderPage(reply, request, {
      title: 'Eventos',
      body:
        events.length === 0
          ? html`<p>Nenhum evento à venda no momento.</p>`
          : html`${events.map(
              (event) => html`<article>
                <h2><a href="/eventos/${event.id}">${event.name}</a></h2>
                ${eventDetails(event)}
              </article>`,
            )}`,
    });
  });

  app.get<{ Params: { id: string } }>('/eventos/:id', async (request, reply) => {
    const event = await getOnSale(pool, request.params.id);
    if (!event) return reply.callNotFound();
    const seats = availableSeats(event, await countOccupied(pool, event.id));
    return renderEventPage(reply, request, { event: { ...event, availableSeats: seats } });
  });
}
