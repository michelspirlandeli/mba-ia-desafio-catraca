import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { html } from './html.ts';
import { renderPage } from './layout.ts';

/** Páginas de erro genéricas. Uma rota responde 404 com `reply.callNotFound()`. */
export function registerErrorPages(app: FastifyInstance): void {
  app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) =>
    renderPage(reply, request, {
      title: 'Página não encontrada',
      status: 404,
      body: html`<p>O endereço não existe ou não está disponível.</p>`,
    }),
  );

  app.setErrorHandler((error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      return renderPage(reply, request, {
        title: 'Requisição inválida',
        status,
        body: html`<p>Não foi possível entender os dados enviados.</p>`,
      });
    }
    request.log.error(error);
    return renderPage(reply, request, {
      title: 'Erro inesperado',
      status: 500,
      body: html`<p>Algo deu errado. Tente de novo em instantes.</p>`,
    });
  });
}
