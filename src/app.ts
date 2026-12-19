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
import { registerPartnerApi } from './partner-api/routes.ts';
import { registerMyTicketsRoutes } from './storefront/my-tickets-routes.ts';
import { registerPurchaseRoutes } from './storefront/routes.ts';

export type AppContext = { pool: Pool; config: Config };

/**
 * Caminho com codificação inválida (`%zz`) segue como texto literal, para a rota
 * responder como a qualquer id malformado, em vez do erro 400 do roteador.
 */
function decodablePath(url: string): string {
  const [path = ''] = url.split('?', 1);
  try {
    decodeURIComponent(path);
    return url;
  } catch {
    return path.replaceAll('%', '%25') + url.slice(path.length);
  }
}

/** Monta a aplicação sem escutar porta. Cada feature registra aqui as suas rotas. */
export function buildApp(
  context: AppContext,
  { logger = false }: { logger?: boolean } = {},
): FastifyInstance {
  const { pool } = context;
  const app = Fastify({
    logger: logger && { level: 'warn' },
    rewriteUrl: ({ url = '/' }) => decodablePath(url),
    // Um id longo demais chega à rota, que o trata como qualquer id malformado.
    routerOptions: { maxParamLength: 16_384 },
  });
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
  registerPartnerApi(app, context);

  return app;
}
