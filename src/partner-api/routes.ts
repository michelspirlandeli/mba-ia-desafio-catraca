import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
import { isEmail, normalizeEmail } from '../accounts/users.ts';
import type { AppContext } from '../app.ts';
import { toIsoBrasilia } from '../format.ts';
import { listOnSaleWithSeats } from '../tickets/on-sale.ts';
import { purchaseTicket } from '../tickets/purchase.ts';
import { findTicket } from '../tickets/tickets.ts';

const ERROR_STATUS = {
  unauthorized: 401,
  not_found: 404,
  event_not_available: 404,
  ticket_not_found: 404,
  sold_out: 409,
  invalid_request: 422,
  internal_error: 500,
};

const sendError = (reply: FastifyReply, error: keyof typeof ERROR_STATUS) =>
  reply.code(ERROR_STATUS[error]).send({ error });

/** Compara em tempo constante. O resumo iguala os tamanhos, que `timingSafeEqual` exige. */
function sameKey(received: unknown, expected: string): boolean {
  if (typeof received !== 'string') return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

/** Campos da compra, ou null se o corpo não serve. O cartão é conferido por `purchaseTicket`. */
function parsePurchase(body: unknown): { buyerEmail: string; cardNumber: string } | null {
  if (typeof body !== 'object' || body === null) return null;
  const { buyerEmail, cardNumber } = body as Record<string, unknown>;
  if (typeof buyerEmail !== 'string' || !isEmail(buyerEmail)) return null;
  if (typeof cardNumber !== 'string') return null;
  return { buyerEmail: normalizeEmail(buyerEmail), cardNumber };
}

/** API de parceiros, com chave própria e toda resposta em JSON. */
export function registerPartnerApi(app: FastifyInstance, { pool, config }: AppContext): void {
  app.register(
    async (api) => {
      // Só JSON: os outros tipos, herdados da aplicação, caem no tratamento de erro.
      api.removeContentTypeParser(['text/plain', 'application/x-www-form-urlencoded']);

      // Antes da leitura do corpo, para a chave valer mais que qualquer outra validação.
      api.addHook('onRequest', async (request, reply) => {
        if (!sameKey(request.headers['x-api-key'], config.partnerApiKey)) {
          return sendError(reply, 'unauthorized');
        }
      });

      api.setNotFoundHandler((_request, reply) => sendError(reply, 'not_found'));
      api.setErrorHandler((error: FastifyError, request, reply) => {
        // Os erros 4xx do Fastify são todos do corpo: malformado, grande ou de outro tipo.
        const status = error.statusCode ?? 500;
        if (status >= 400 && status < 500) {
          // No corpo grande demais, o Fastify fecharia a conexão com o envio em curso, e o
          // cliente poderia perder a resposta. Sem isso, o Node descarta o resto do corpo.
          reply.removeHeader('connection');
          return sendError(reply, 'invalid_request');
        }
        request.log.error(error);
        return sendError(reply, 'internal_error');
      });

      api.get('/events', async () => {
        const events = await listOnSaleWithSeats(pool);
        return events.map(({ id, name, startsAt, priceCents, availableSeats }) => ({
          id,
          name,
          startsAt: toIsoBrasilia(startsAt),
          priceCents,
          availableSeats,
        }));
      });

      api.post<{ Params: { eventId: string } }>(
        '/events/:eventId/purchases',
        async (request, reply) => {
          const input = parsePurchase(request.body);
          if (!input) return sendError(reply, 'invalid_request');
          const { eventId } = request.params;
          const result = await purchaseTicket(pool, config, {
            ...input,
            eventId,
            channel: 'partner',
          });
          if (!result.ok) {
            const { reason } = result;
            return sendError(reply, reason === 'invalid_card' ? 'invalid_request' : reason);
          }
          const { id, code, status } = result.ticket;
          return reply.code(202).send({ ticketId: id, code, status });
        },
      );

      api.get<{ Params: { ticketId: string } }>('/tickets/:ticketId', async (request, reply) => {
        const ticket = await findTicket(pool, request.params.ticketId);
        if (!ticket) return sendError(reply, 'ticket_not_found');
        const { id, code, eventId, status, checkedInAt } = ticket;
        return { ticketId: id, code, eventId, status, checkedIn: checkedInAt !== null };
      });
    },
    { prefix: '/api/partner' },
  );
}
