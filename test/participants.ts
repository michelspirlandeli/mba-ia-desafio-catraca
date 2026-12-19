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
