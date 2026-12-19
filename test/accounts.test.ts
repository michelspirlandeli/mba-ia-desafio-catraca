import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { createTestApp, login, postForm, sessionCookie, type TestApp } from './helpers.ts';

let t: TestApp;
before(async () => {
  t = await createTestApp();
});
after(() => t.close());

const get = (url: string, cookie = '') => t.app.inject({ url, headers: { cookie } });

test('AC3: cadastra, sai de fato e entra de novo', async () => {
  const account = { name: 'Ana Souza', email: ' Ana@Exemplo.com ', password: 'segredo1' };
  const signUp = await postForm(t.app, '/cadastro', account);
  assert.equal(signUp.statusCode, 303);
  assert.equal(signUp.headers.location, '/');
  const setCookie = String(signUp.headers['set-cookie']);
  for (const attribute of [/HttpOnly/, /SameSite=Lax/, /Max-Age=604800/, /Path=\//]) {
    assert.match(setCookie, attribute);
  }

  const cookie = sessionCookie(signUp);
  assert.match((await get('/', cookie)).body, /Ana Souza/);

  const signOut = await postForm(t.app, '/sair', {}, cookie);
  assert.equal(signOut.statusCode, 303);
  assert.doesNotMatch((await get('/', cookie)).body, /Ana Souza/);

  const signIn = await postForm(t.app, '/entrar', {
    email: 'ANA@exemplo.com',
    password: account.password,
  });
  assert.equal(signIn.statusCode, 303);
  assert.equal(signIn.headers.location, '/');
  assert.match((await get('/', sessionCookie(signIn))).body, /Ana Souza/);
});

test('AC3: e-mail repetido responde 409, mesmo com outra caixa', async () => {
  const response = await postForm(t.app, '/cadastro', {
    name: 'Outra',
    email: 'PARTICIPANTE@Catraca.test',
    password: 'segredo1',
  });
  assert.equal(response.statusCode, 409);
  assert.match(response.body, /já está cadastrado/);
  assert.equal(response.cookies.length, 0);
});

test('AC3: cadastros simultâneos do mesmo e-mail criam uma conta só', async () => {
  const account = { name: 'Bis', email: 'bis@exemplo.com', password: 'segredo1' };
  const responses = await Promise.all(
    Array.from({ length: 5 }, () => postForm(t.app, '/cadastro', account)),
  );
  assert.deepEqual(responses.map((r) => r.statusCode).sort(), [303, 409, 409, 409, 409]);
});

test('AC3: senha errada e e-mail inexistente respondem 401 com a mesma mensagem', async () => {
  for (const email of [SEED_USERS.participant.email, 'ninguem@exemplo.com']) {
    const response = await postForm(t.app, '/entrar', { email, password: 'errada-123' });
    assert.equal(response.statusCode, 401);
    assert.match(response.body, /E-mail ou senha incorretos\./);
    assert.equal(response.cookies.length, 0);
  }
});

test('AC3: campos inválidos respondem 422', async () => {
  const valid = { name: 'Léo', email: 'leo@exemplo.com', password: 'segredo1' };
  const invalid = [
    {},
    { ...valid, name: '   ' },
    { ...valid, name: '\0' },
    { ...valid, email: 'sem-arroba' },
    { ...valid, email: 'a@b@c.com' },
    { ...valid, password: '12345' },
  ];
  for (const fields of invalid) {
    const response = await postForm(t.app, '/cadastro', fields);
    assert.equal(response.statusCode, 422, JSON.stringify(fields));
  }
  assert.equal((await postForm(t.app, '/entrar', {})).statusCode, 422);
  assert.equal((await postForm(t.app, '/entrar', { email: 'a@b.c' })).statusCode, 422);
});

test('corpo estranho nunca gera 500', async () => {
  const bodies: [string | undefined, string][] = [
    ['application/json', '{'],
    ['application/json', 'null'],
    ['application/json', '{"name":{"a":1},"email":[],"password":3}'],
    ['application/x-www-form-urlencoded', 'name=a&name=b&email=%ZZ&email=%00&__proto__=x'],
    ['application/x-www-form-urlencoded', 'email=%00a%40b.c&password=%00%00%00%00%00%00%00'],
    ['text/xml', '<a/>'],
    [undefined, ''],
  ];
  for (const url of ['/cadastro', '/entrar', '/sair']) {
    for (const [type, payload] of bodies) {
      const response = await t.app.inject({
        method: 'POST',
        url,
        headers: type ? { 'content-type': type } : {},
        payload,
      });
      assert.ok(response.statusCode < 500, `${url} ${type} ${payload}: ${response.statusCode}`);
    }
  }
});

test('AC4: o cadastro ignora o papel informado', async () => {
  const signUp = await postForm(t.app, '/cadastro', {
    name: 'Esperto',
    email: 'esperto@exemplo.com',
    password: 'segredo1',
    role: 'organizer',
  });
  assert.equal(signUp.headers.location, '/');
  assert.equal((await get('/organizador', sessionCookie(signUp))).statusCode, 403);
  const { rows } = await t.pool.query('SELECT role FROM users WHERE email = $1', [
    'esperto@exemplo.com',
  ]);
  assert.deepEqual(rows, [{ role: 'participant' }]);
});

test('AC5: a área de organizador só abre para organizador', async () => {
  const visitor = await get('/organizador');
  assert.equal(visitor.statusCode, 303);
  assert.equal(visitor.headers.location, '/entrar');

  const { participant, organizerA, organizerB } = SEED_USERS;
  const asParticipant = await login(t.app, participant.email, participant.password);
  assert.equal((await get('/organizador', asParticipant)).statusCode, 403);

  for (const { email, password } of [organizerA, organizerB]) {
    const signIn = await postForm(t.app, '/entrar', { email, password });
    assert.equal(signIn.headers.location, '/organizador');
    const page = await get('/organizador', sessionCookie(signIn));
    assert.equal(page.statusCode, 200);
    assert.match(page.body, /Meus eventos/);
  }
});

test('nome com HTML aparece escapado', async () => {
  const name = '<script>alert(1)</script>';
  const account = { name, email: 'xss@exemplo.com', password: 'segredo1' };
  const cookie = sessionCookie(await postForm(t.app, '/cadastro', account));
  const signedIn = await get('/', cookie);
  const rejected = await postForm(t.app, '/cadastro', account);
  for (const { body } of [signedIn, rejected]) {
    assert.ok(body.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!body.includes(name));
  }
});

test('sessão vencida ou inventada não vale, e o banco não guarda o token', async () => {
  const { email, password } = SEED_USERS.participant;
  const cookie = await login(t.app, email, password);
  const token = cookie.split('=')[1];
  const stored = await t.pool.query('SELECT 1 FROM sessions WHERE token_hash = $1', [token]);
  assert.equal(stored.rowCount, 0);

  await t.pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second'`);
  assert.equal((await get('/organizador', cookie)).headers.location, '/entrar');
  assert.equal(
    (await get('/organizador', 'catraca_session=inventada')).headers.location,
    '/entrar',
  );
});
