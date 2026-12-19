import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool } from '../db/pool.ts';
import { html } from '../http/html.ts';
import { renderPage } from '../http/layout.ts';
import { findSessionUser, type Role, SESSION_COOKIE, type User } from './session.ts';

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

/** Token do cookie, lido direto do cabeçalho para não depender da ordem dos hooks. */
export function sessionToken(request: FastifyRequest): string | undefined {
  const header = request.headers.cookie;
  return header ? request.server.parseCookie(header)[SESSION_COOKIE] : undefined;
}

/** Preenche `request.user` em toda rota. */
export function registerSession(app: FastifyInstance, pool: Pool): void {
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const token = sessionToken(request);
    if (token) request.user = await findSessionUser(pool, token);
  });
}

/** preHandler: visitante vai para o login; outro papel recebe 403. */
export function requireRole(role: Role) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) return reply.redirect('/entrar', 303);
    if (request.user.role !== role) {
      return renderPage(reply, request, {
        title: 'Acesso negado',
        status: 403,
        body: html`<p>Sua conta não tem acesso a esta área.</p>`,
      });
    }
  };
}
