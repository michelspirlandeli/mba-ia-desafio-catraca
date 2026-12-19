import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerSession, requireRole } from './accounts/guard.ts';
import { registerAccountRoutes } from './accounts/routes.ts';
import type { Config } from './config.ts';
import type { Pool } from './db/pool.ts';
import { registerErrorPages } from './http/errors.ts';
import { html } from './http/html.ts';
import { renderPage } from './http/layout.ts';

export type AppContext = { pool: Pool; config: Config };

/** Monta a aplicação sem escutar porta. Cada feature registra aqui as suas rotas. */
export function buildApp(
  context: AppContext,
  { logger = false }: { logger?: boolean } = {},
): FastifyInstance {
  const { pool } = context;
  const app = Fastify({ logger: logger && { level: 'warn' } });
  app.register(cookie);
  app.register(formbody);

  registerSession(app, pool);
  registerErrorPages(app);

  app.get('/healthz', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });

  app.get('/', async (request, reply) =>
    renderPage(reply, request, {
      title: 'Eventos',
      body: html`<p>Nenhum evento à venda no momento.</p>`,
    }),
  );

  registerAccountRoutes(app, context);

  app.get('/organizador', { preHandler: requireRole('organizer') }, async (request, reply) =>
    renderPage(reply, request, {
      title: 'Meus eventos',
      body: html`<p>Você ainda não tem eventos.</p>`,
    }),
  );

  return app;
}
