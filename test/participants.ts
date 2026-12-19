import type { FastifyInstance } from 'fastify';
import { postForm, sessionCookie } from './helpers.ts';

export const APPROVED = '4000000000000001';
export const DECLINED = '4000000000000002';

let created = 0;

/** Cria uma conta nova pelo cadastro e devolve o e-mail e o cabeçalho `Cookie`. */
export async function signUp(app: FastifyInstance) {
  const email = `pessoa${++created}@catraca.test`;
  const fields = { name: `Pessoa ${created}`, email, password: 'segredo-1' };
  return { email, cookie: sessionCookie(await postForm(app, '/cadastro', fields)) };
}

export const getPage = (app: FastifyInstance, url: string, cookie = '') =>
  app.inject({ url, headers: { cookie } });

/** Envia o formulário de compra da página do evento. */
export const buyOnWeb = (
  app: FastifyInstance,
  eventId: string,
  cookie = '',
  cardNumber = APPROVED,
) => postForm(app, `/eventos/${eventId}/comprar`, { cardNumber }, cookie);

/** Ingressos que a conta vê em "Meus ingressos", na ordem da página. */
export async function shownTickets(app: FastifyInstance, cookie: string) {
  const { body } = await getPage(app, '/meus-ingressos', cookie);
  return body
    .split('<article>')
    .slice(1)
    .map((article) => {
      const field = (label: string) =>
        new RegExp(`<dt>${label}</dt><dd>([^<]*)</dd>`).exec(article)?.[1];
      return {
        event: /<h2>([^<]*)<\/h2>/.exec(article)?.[1],
        date: field('Data'),
        status: field('Status'),
        code: field('Código'),
      };
    });
}
