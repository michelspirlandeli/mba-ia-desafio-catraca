import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db/pool.ts';
import { formatAmount, formatDateTime, formatMoney, toDateTimeField } from '../format.ts';
import { type Html, html } from '../http/html.ts';
import { errorText, renderPage } from '../http/layout.ts';
import { type Dashboard, getDashboard } from '../operations/dashboard.ts';
import { type EventRecord, type EventState, eventState } from './events.ts';
import type { EventErrors, EventForm } from './input.ts';

export type FormState = { form?: EventForm; errors?: EventErrors };
type ManagementPage = FormState & {
  event: EventRecord;
  status?: number;
  error?: string;
  notice?: string;
};

export const STATE_LABELS: Record<EventState, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  cancelled: 'Cancelado',
};

export const managementPath = (eventId: string) => `/organizador/eventos/${eventId}`;

/** Formulário de criação e de edição. Sem validação no HTML: quem responde é o servidor. */
export function eventForm(action: string, submit: string, { form, errors = {} }: FormState): Html {
  return html`<form class="stack" method="post" action="${action}">
    <label for="name">Nome</label>
    <input id="name" name="name" value="${form?.name}">
    ${errorText(errors.name)}
    <label for="startsAt">Data e hora de início (horário de Brasília)</label>
    <input id="startsAt" name="startsAt" type="datetime-local" value="${form?.startsAt}">
    ${errorText(errors.startsAt)}
    <label for="venue">Local</label>
    <input id="venue" name="venue" value="${form?.venue}">
    ${errorText(errors.venue)}
    <label for="capacity">Lotação</label>
    <input id="capacity" name="capacity" inputmode="numeric" value="${form?.capacity}">
    ${errorText(errors.capacity)}
    <label for="price">Preço (R$)</label>
    <input id="price" name="price" inputmode="decimal" value="${form?.price}">
    ${errorText(errors.price)}
    <button type="submit">${submit}</button>
  </form>`;
}

const currentValues = (event: EventRecord): EventForm => ({
  name: event.name,
  startsAt: toDateTimeField(event.startsAt),
  venue: event.venue,
  capacity: String(event.capacity),
  price: formatAmount(event.priceCents),
});

function detailsSection(event: EventRecord): Html {
  return html`<section>
    <h2>Dados do evento</h2>
    <dl>
      <dt>Estado</dt><dd>${STATE_LABELS[eventState(event)]}</dd>
      <dt>Data</dt><dd>${formatDateTime(event.startsAt)}</dd>
      <dt>Local</dt><dd>${event.venue}</dd>
      <dt>Lotação</dt><dd>${event.capacity}</dd>
      <dt>Preço</dt><dd>${formatMoney(event.priceCents)}</dd>
    </dl>
  </section>`;
}

function dashboardSection(dashboard: Dashboard): Html {
  return html`<section>
    <h2>Painel</h2>
    <dl>
      <dt>Confirmados</dt><dd data-metric="confirmed">${dashboard.confirmed}</dd>
      <dt>Pendentes</dt><dd data-metric="pending">${dashboard.pending}</dd>
      <dt>Check-ins</dt><dd data-metric="checkins">${dashboard.checkIns}</dd>
      <dt>Vagas disponíveis</dt><dd data-metric="available">${dashboard.availableSeats}</dd>
      <dt>Receita</dt><dd data-metric="revenue">${formatMoney(dashboard.revenueCents)}</dd>
      <dt>Estornados</dt><dd data-metric="refunded">${dashboard.refunded}</dd>
    </dl>
  </section>`;
}

function checkInSection(event: EventRecord): Html | false {
  return (
    eventState(event) !== 'draft' &&
    html`<section>
      <h2>Check-in</h2>
      <form class="stack" method="post" action="${managementPath(event.id)}/check-in">
        <label for="code">Código do ingresso</label>
        <input id="code" name="code" autocomplete="off" autocapitalize="characters">
        <button type="submit">Registrar entrada</button>
      </form>
    </section>`
  );
}

function publishSection(event: EventRecord): Html | false {
  return (
    eventState(event) === 'draft' &&
    html`<section>
      <h2>Publicar</h2>
      <p>Depois de publicado, o evento aparece na vitrine e pode ser vendido.</p>
      <form method="post" action="${managementPath(event.id)}/publicar">
        <button type="submit">Publicar evento</button>
      </form>
    </section>`
  );
}

function editSection(event: EventRecord, { form = currentValues(event), errors }: FormState) {
  return (
    eventState(event) !== 'cancelled' &&
    html`<section>
      <h2>Editar</h2>
      ${eventForm(`${managementPath(event.id)}/editar`, 'Salvar alterações', { form, errors })}
    </section>`
  );
}

function cancelSection(event: EventRecord): Html | false {
  return (
    eventState(event) === 'published' &&
    html`<section>
      <h2>Cancelar</h2>
      <p>O cancelamento é irreversível: o evento sai de venda, os ingressos confirmados são
        estornados e os pendentes são cancelados.</p>
      <form method="post" action="${managementPath(event.id)}/cancelar">
        <button type="submit">Cancelar evento</button>
      </form>
    </section>`
  );
}

/** Página de gestão. Cada seção decide, pelo estado do evento, se aparece. */
export async function renderManagement(
  db: Db,
  reply: FastifyReply,
  request: FastifyRequest,
  { event, status, error, notice, form, errors }: ManagementPage,
): Promise<FastifyReply> {
  const dashboard = await getDashboard(db, event);
  return renderPage(reply, request, {
    title: event.name,
    status,
    body: html`<p><a href="/organizador">Voltar para meus eventos</a></p>
      ${errorText(error)}
      ${notice !== undefined && html`<p class="notice" role="status"><strong>${notice}</strong></p>`}
      ${detailsSection(event)}
      ${dashboardSection(dashboard)}
      ${checkInSection(event)}
      ${publishSection(event)}
      ${editSection(event, { form, errors })}
      ${cancelSection(event)}`,
  });
}
