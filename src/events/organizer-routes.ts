import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requireRole } from '../accounts/guard.ts';
import type { AppContext } from '../app.ts';
import { cancelEvent } from '../cancellation/cancellation.ts';
import { formatDateTime } from '../format.ts';
import { formField } from '../http/form.ts';
import { html } from '../http/html.ts';
import { renderPage } from '../http/layout.ts';
import { CHECK_IN_MESSAGES, checkIn } from '../operations/checkin.ts';
import {
  type ChangeResult,
  createEvent,
  eventState,
  findOwnedEvent,
  listOwnedEvents,
  publishEvent,
  updateEvent,
} from './events.ts';
import { type EventErrors, parseEventInput } from './input.ts';
import {
  eventForm,
  type FormState,
  managementPath,
  renderManagement,
  STATE_LABELS,
} from './management.ts';

type EventRequest = FastifyRequest<{ Params: { id: string } }>;

function renderCreation(
  reply: FastifyReply,
  request: FastifyRequest,
  state: FormState = {},
  status = 200,
) {
  return renderPage(reply, request, {
    title: 'Criar evento',
    status,
    body: eventForm('/organizador/eventos', 'Criar evento', state),
  });
}

export function registerOrganizerRoutes(app: FastifyInstance, { pool }: AppContext): void {
  const organizerOnly = { preHandler: requireRole('organizer') };
  // `requireRole` já barrou quem não tem sessão de organizador.
  const organizerId = (request: FastifyRequest) => (request.user as { id: string }).id;
  const ownedEvent = (request: EventRequest) =>
    findOwnedEvent(pool, organizerId(request), request.params.id);

  /** Responde ao resultado de uma mudança: volta para a gestão ou explica a recusa. */
  async function finishChange(request: EventRequest, reply: FastifyReply, result: ChangeResult) {
    if (result === 'ok') return reply.redirect(managementPath(request.params.id), 303);
    const event = result === 'cancelled' ? await ownedEvent(request) : null;
    if (!event) return reply.callNotFound();
    return renderManagement(pool, reply, request, {
      event,
      status: 409,
      error: 'Este evento foi cancelado e não pode mais ser alterado.',
    });
  }

  app.get('/organizador', organizerOnly, async (request, reply) => {
    const events = await listOwnedEvents(pool, organizerId(request));
    return renderPage(reply, request, {
      title: 'Meus eventos',
      body: html`<p><a href="/organizador/eventos/novo">Criar evento</a></p>
        ${
          events.length === 0
            ? html`<p>Você ainda não tem eventos.</p>`
            : html`<ul>${events.map(
                (event) => html`<li>
                  <a href="${managementPath(event.id)}">${event.name}</a>:
                  ${formatDateTime(event.startsAt)}, ${STATE_LABELS[eventState(event)]}
                </li>`,
              )}</ul>`
        }`,
    });
  });

  app.get('/organizador/eventos/novo', organizerOnly, async (request, reply) =>
    renderCreation(reply, request),
  );

  app.post('/organizador/eventos', organizerOnly, async (request, reply) => {
    const input = parseEventInput(request.body, new Date());
    if (!input.ok) return renderCreation(reply, request, input, 422);
    const id = await createEvent(pool, organizerId(request), input.value);
    return reply.redirect(managementPath(id), 303);
  });

  app.get('/organizador/eventos/:id', organizerOnly, async (request: EventRequest, reply) => {
    const event = await ownedEvent(request);
    return event ? renderManagement(pool, reply, request, { event }) : reply.callNotFound();
  });

  app.post(
    '/organizador/eventos/:id/editar',
    organizerOnly,
    async (request: EventRequest, reply) => {
      const input = parseEventInput(request.body, new Date());
      const { form } = input;
      const reject = async (errors: EventErrors) => {
        const event = await ownedEvent(request);
        if (!event) return reply.callNotFound();
        if (event.cancelledAt) return finishChange(request, reply, 'cancelled');
        return renderManagement(pool, reply, request, { event, status: 422, form, errors });
      };
      if (!input.ok) return reject(input.errors);

      const key = { eventId: request.params.id, organizerId: organizerId(request) };
      const result = await updateEvent(pool, key, input.value);
      if (result === 'capacity_below_occupied') {
        return reject({ capacity: 'A lotação não pode ser menor que as vagas já ocupadas.' });
      }
      return finishChange(request, reply, result);
    },
  );

  app.post(
    '/organizador/eventos/:id/publicar',
    organizerOnly,
    async (request: EventRequest, reply) => {
      const key = { eventId: request.params.id, organizerId: organizerId(request) };
      return finishChange(request, reply, await publishEvent(pool, key));
    },
  );

  app.post(
    '/organizador/eventos/:id/cancelar',
    organizerOnly,
    async (request: EventRequest, reply) => {
      const key = { eventId: request.params.id, organizerId: organizerId(request) };
      const result = await cancelEvent(pool, key);
      if (result !== 'not_published') {
        // Repetir o cancelamento não é erro: o evento já está como pedido.
        return finishChange(request, reply, result === 'not_found' ? result : 'ok');
      }
      const event = await ownedEvent(request);
      if (!event) return reply.callNotFound();
      return renderManagement(pool, reply, request, {
        event,
        status: 409,
        error: 'Só um evento publicado pode ser cancelado.',
      });
    },
  );

  app.post(
    '/organizador/eventos/:id/check-in',
    organizerOnly,
    async (request: EventRequest, reply) => {
      const key = { eventId: request.params.id, organizerId: organizerId(request) };
      const result = await checkIn(pool, { ...key, code: formField(request.body, 'code') });
      // Lido depois do check-in, para a página já trazer o estado que ele encontrou.
      const event = result && (await ownedEvent(request));
      if (!event) return reply.callNotFound();
      return renderManagement(pool, reply, request, { event, notice: CHECK_IN_MESSAGES[result] });
    },
  );
}
