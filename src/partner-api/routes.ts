import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
import type { AppContext } from '../app.ts';

const ERROR_STATUS = {
  unauthorized: 401,
  not_found: 404,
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

/** API de parceiros, com chave própria e toda resposta em JSON. */
export function registerPartnerApi(app: FastifyInstance, { config }: AppContext): void {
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
        if (status >= 400 && status < 500) return sendError(reply, 'invalid_request');
        request.log.error(error);
        return sendError(reply, 'internal_error');
      });
    },
    { prefix: '/api/partner' },
  );
}
