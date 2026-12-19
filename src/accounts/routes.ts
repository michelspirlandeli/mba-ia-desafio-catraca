import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppContext } from '../app.ts';
import { formField } from '../http/form.ts';
import { type Html, html } from '../http/html.ts';
import { renderPage } from '../http/layout.ts';
import { sessionToken } from './guard.ts';
import {
  createSession,
  deleteSession,
  SESSION_COOKIE,
  SESSION_SECONDS,
  type User,
} from './session.ts';
import {
  authenticate,
  createParticipant,
  type FieldErrors,
  type SignUpInput,
  validateSignUp,
} from './users.ts';

type FormState = { status?: number; email?: string; error?: string };
type SignUpState = { status?: number; input?: SignUpInput; errors?: FieldErrors };

const homeOf = (user: User) => (user.role === 'organizer' ? '/organizador' : '/');
const errorText = (message?: string): Html | false =>
  message !== undefined && html`<p class="error" role="alert">${message}</p>`;

function renderSignUp(
  reply: FastifyReply,
  request: FastifyRequest,
  { status, input, errors = {} }: SignUpState = {},
) {
  return renderPage(reply, request, {
    title: 'Criar conta',
    status,
    body: html`<form class="stack" method="post" action="/cadastro">
        <label for="name">Nome</label>
        <input id="name" name="name" autocomplete="name" value="${input?.name}">
        ${errorText(errors.name)}
        <label for="email">E-mail</label>
        <input id="email" name="email" inputmode="email" autocomplete="email" value="${input?.email}">
        ${errorText(errors.email)}
        <label for="password">Senha</label>
        <input id="password" name="password" type="password" autocomplete="new-password">
        ${errorText(errors.password)}
        <button type="submit">Criar conta</button>
      </form>
      <p>Já tem conta? <a href="/entrar">Entrar</a></p>`,
  });
}

function renderSignIn(
  reply: FastifyReply,
  request: FastifyRequest,
  { status, email, error }: FormState = {},
) {
  return renderPage(reply, request, {
    title: 'Entrar',
    status,
    body: html`${errorText(error)}
      <form class="stack" method="post" action="/entrar">
        <label for="email">E-mail</label>
        <input id="email" name="email" inputmode="email" autocomplete="username" value="${email}">
        <label for="password">Senha</label>
        <input id="password" name="password" type="password" autocomplete="current-password">
        <button type="submit">Entrar</button>
      </form>
      <p>Ainda não tem conta? <a href="/cadastro">Criar conta</a></p>`,
  });
}

export function registerAccountRoutes(app: FastifyInstance, { pool }: AppContext): void {
  async function signIn(request: FastifyRequest, reply: FastifyReply, user: User) {
    const previous = sessionToken(request);
    if (previous) await deleteSession(pool, previous);
    const token = await createSession(pool, user.id);
    return reply
      .setCookie(SESSION_COOKIE, token, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        maxAge: SESSION_SECONDS,
      })
      .redirect(homeOf(user), 303);
  }

  app.get('/cadastro', async (request, reply) =>
    request.user ? reply.redirect(homeOf(request.user), 303) : renderSignUp(reply, request),
  );

  app.post('/cadastro', async (request, reply) => {
    const input = {
      name: formField(request.body, 'name'),
      email: formField(request.body, 'email'),
      password: formField(request.body, 'password'),
    };
    const errors = validateSignUp(input);
    if (Object.keys(errors).length > 0) {
      return renderSignUp(reply, request, { status: 422, input, errors });
    }
    const user = await createParticipant(pool, input);
    if (!user) {
      const taken = { email: 'Este e-mail já está cadastrado.' };
      return renderSignUp(reply, request, { status: 409, input, errors: taken });
    }
    return signIn(request, reply, user);
  });

  app.get('/entrar', async (request, reply) =>
    request.user ? reply.redirect(homeOf(request.user), 303) : renderSignIn(reply, request),
  );

  app.post('/entrar', async (request, reply) => {
    const email = formField(request.body, 'email');
    const password = formField(request.body, 'password');
    if (!email.trim() || !password) {
      return renderSignIn(reply, request, {
        status: 422,
        email,
        error: 'Informe o e-mail e a senha.',
      });
    }
    const user = await authenticate(pool, email, password);
    if (!user) {
      return renderSignIn(reply, request, {
        status: 401,
        email,
        error: 'E-mail ou senha incorretos.',
      });
    }
    return signIn(request, reply, user);
  });

  app.post('/sair', async (request, reply) => {
    const token = sessionToken(request);
    if (token) await deleteSession(pool, token);
    return reply.clearCookie(SESSION_COOKIE, { path: '/' }).redirect('/', 303);
  });
}
