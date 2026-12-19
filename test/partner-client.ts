import type { FastifyInstance } from 'fastify';
import { APPROVED } from './participants.ts';

// A chave da configuração padrão, escrita por extenso.
const headers = { 'x-api-key': 'catraca-parceiro-dev-key' };

/** Compra pela API de parceiros. */
export const buyOnApi = (app: FastifyInstance, eventId: string, cardNumber = APPROVED) =>
  app.inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers,
    payload: { buyerEmail: 'cliente@parceiro.test', cardNumber },
  });

/** Ingresso como a API de parceiros o mostra. */
export const ticketOnApi = async (app: FastifyInstance, ticketId: string) =>
  (await app.inject({ url: `/api/partner/tickets/${ticketId}`, headers })).json();

export async function isListedOnApi(app: FastifyInstance, eventId: string): Promise<boolean> {
  const events: { id: string }[] = (
    await app.inject({ url: '/api/partner/events', headers })
  ).json();
  return events.some(({ id }) => id === eventId);
}
