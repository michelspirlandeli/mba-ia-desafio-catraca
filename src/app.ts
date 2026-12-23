import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyInstance } from 'fastify';
import { registerSession } from './accounts/guard.ts';
import { registerAccountRoutes } from './accounts/routes.ts';
import type { Config } from './config.ts';
import type { Pool } from './db/pool.ts';
import { registerOrganizerRoutes } from './events/organizer-routes.ts';
import { registerStorefrontRoutes } from './events/storefront-routes.ts';
import { registerErrorPages } from './http/errors.ts';
import { registerMyTicketsRoutes } from './storefront/my-tickets-routes.ts';
import { registerPurchaseRoutes } from './storefront/routes.ts';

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

  registerAccountRoutes(app, context);
  registerOrganizerRoutes(app, context);
  registerStorefrontRoutes(app, context);
  registerPurchaseRoutes(app, context);
  registerMyTicketsRoutes(app, context);

  return app;
}
