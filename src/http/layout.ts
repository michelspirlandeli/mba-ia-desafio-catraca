import type { FastifyReply, FastifyRequest } from 'fastify';
import type { User } from '../accounts/session.ts';
import { type Html, html, raw } from './html.ts';

type Page = { title: string; body: Html; status?: number };

const CSS = raw(`
  :root { color-scheme: light; font-family: system-ui, sans-serif; line-height: 1.5; color: #1c2430; }
  body { margin: 0; background: #f6f7f9; }
  header { background: #1f3a5f; color: #fff; padding: .75rem 1rem; }
  nav { max-width: 56rem; margin: auto; display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; align-items: center; }
  nav a { color: #fff; }
  nav .user { margin-left: auto; overflow-wrap: anywhere; }
  nav form { margin: 0; }
  main { max-width: 56rem; margin: 1.5rem auto; padding: 0 1rem; overflow-wrap: anywhere; }
  form.stack { display: grid; gap: .25rem; max-width: 26rem; }
  form.stack label { margin-top: .5rem; font-weight: 600; }
  form.stack button { margin-top: 1rem; }
  input, button { font: inherit; padding: .5rem; border: 1px solid #8a94a3; border-radius: 4px; }
  button { background: #1f3a5f; color: #fff; cursor: pointer; }
  nav button { padding: .2rem .6rem; border-color: #fff; }
  .error { color: #a11212; margin: 0; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: .25rem 1rem; }
  dt { font-weight: 600; }
  dd { margin: 0; }
  .notice { background: #fff; border-left: 4px solid #1f3a5f; padding: .75rem 1rem; }
`);

/** Mensagem de erro de um campo ou formulário; some quando não há mensagem. */
export const errorText = (message?: string): Html | false =>
  message !== undefined && html`<p class="error" role="alert">${message}</p>`;

function navigation(user: User | null): Html {
  if (!user) {
    return html`<a href="/">Eventos</a> <a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`;
  }
  return html`<a href="/">Eventos</a>
    ${user.role === 'organizer' && html`<a href="/organizador">Meus eventos</a>`}
    ${user.role === 'participant' && html`<a href="/meus-ingressos">Meus ingressos</a>`}
    <span class="user">${user.name}</span>
    <form method="post" action="/sair"><button type="submit">Sair</button></form>`;
}

export function renderPage(
  reply: FastifyReply,
  request: FastifyRequest,
  { title, body, status = 200 }: Page,
): FastifyReply {
  const page = html`<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} | Catraca</title>
    <style>${CSS}</style>
  </head>
  <body>
    <header><nav>${navigation(request.user)}</nav></header>
    <main>
      <h1>${title}</h1>
      ${body}
    </main>
  </body>
</html>
`;
  return reply
    .code(status)
    .header('Cache-Control', 'no-store')
    .type('text/html; charset=utf-8')
    .send(page.value);
}
