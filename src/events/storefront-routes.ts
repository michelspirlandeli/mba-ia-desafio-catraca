import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppContext } from '../app.ts';
import { formatDateTime, formatMoney } from '../format.ts';
import { type Html, html } from '../http/html.ts';
import { renderPage } from '../http/layout.ts';
import { type EventRecord, getOnSale, listOnSale } from './events.ts';

const eventDetails = (event: EventRecord): Html => html`<dl>
  <dt>Data</dt><dd>${formatDateTime(event.startsAt)}</dd>
  <dt>Local</dt><dd>${event.venue}</dd>
  <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
</dl>`;

/** Página pública do evento à venda. `purchase` é o lugar da compra. */
export function renderEventPage(
  reply: FastifyReply,
  request: FastifyRequest,
  { event, purchase, status }: { event: EventRecord; purchase?: Html; status?: number },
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
    const events = await listOnSale(pool);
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
    return event ? renderEventPage(reply, request, { event }) : reply.callNotFound();
  });
}
