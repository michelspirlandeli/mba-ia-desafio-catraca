import type { FastifyInstance } from 'fastify';
import { requireRole } from '../accounts/guard.ts';
import type { User } from '../accounts/session.ts';
import type { AppContext } from '../app.ts';
import { formatDateTime } from '../format.ts';
import { html } from '../http/html.ts';
import { renderPage } from '../http/layout.ts';
import { statusLabel } from '../tickets/status.ts';
import { listTicketsByUser } from '../tickets/tickets.ts';

export function registerMyTicketsRoutes(app: FastifyInstance, { pool }: AppContext): void {
  app.get('/meus-ingressos', { preHandler: requireRole('participant') }, async (request, reply) => {
    // `requireRole` já barrou quem não tem sessão de participante.
    const tickets = await listTicketsByUser(pool, (request.user as User).id);
    return renderPage(reply, request, {
      title: 'Meus ingressos',
      body:
        tickets.length === 0
          ? html`<p>Você ainda não tem ingressos. <a href="/">Ver eventos</a></p>`
          : html`${tickets.map(
              (ticket) => html`<article>
                <h2>${ticket.eventName}</h2>
                <dl>
                  <dt>Data</dt><dd>${formatDateTime(ticket.eventStartsAt)}</dd>
                  <dt>Status</dt><dd>${statusLabel(ticket.status)}</dd>
                  <dt>Código</dt><dd>${ticket.code}</dd>
                </dl>
              </article>`,
            )}`,
    });
  });
}
