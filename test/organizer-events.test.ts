import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import type { EventForm } from '../src/events/input.ts';
import { formatDateTime } from '../src/format.ts';
import { newId } from '../src/ids.ts';
import { createTestApp, eventFields, login, postForm, type TestApp } from './helpers.ts';

let t: TestApp;
let asA: string;
let asB: string;
let asParticipant: string;

before(async () => {
  t = await createTestApp();
  const { organizerA, organizerB, participant } = SEED_USERS;
  [asA, asB, asParticipant] = await Promise.all([
    login(t.app, organizerA.email, organizerA.password),
    login(t.app, organizerB.email, organizerB.password),
    login(t.app, participant.email, participant.password),
  ]);
});
beforeEach(() => t.pool.query('DELETE FROM events'));
after(() => t.close());

const get = (url: string, cookie: string) => t.app.inject({ url, headers: { cookie } });

async function storedEvents() {
  return (await t.pool.query('SELECT * FROM events ORDER BY id')).rows;
}

/** Cria o evento como A e devolve o endereço da gestão. */
async function createAsA(fields: Partial<EventForm> = {}): Promise<string> {
  const response = await postForm(t.app, '/organizador/eventos', eventFields(fields), asA);
  assert.equal(response.statusCode, 303);
  return String(response.headers.location);
}

const INVALID: Partial<EventForm>[] = [
  { name: '' },
  { name: '   ' },
  { venue: '' },
  ...['', '0', '-1', '1.5', 'abc'].map((capacity) => ({ capacity })),
  ...['', '0', '-5', 'abc'].map((price) => ({ price })),
  ...['', '2020-01-01T10:00', '2027-02-30T10:00'].map((startsAt) => ({ startsAt })),
];

test('AC1 e AC4: criar leva à página de gestão própria, em rascunho', async () => {
  assert.equal((await get('/organizador/eventos/novo', asA)).statusCode, 200);
  const fields = eventFields({ price: '1.234,56' });
  const url = await createAsA(fields);
  assert.match(url, /^\/organizador\/eventos\/evt_[0-9a-z]{16}$/);
  assert.notEqual(await createAsA(), url);

  const page = await get(url, asA);
  assert.equal(page.statusCode, 200);
  for (const text of [fields.name, fields.venue, 'Rascunho', 'R$ 1.234,56', fields.startsAt]) {
    assert.ok(page.body.includes(text), text);
  }
  assert.ok(page.body.includes(formatDateTime(new Date(`${fields.startsAt}:00-03:00`))));
});

test('AC1: criação inválida responde 422, mantém o digitado e não grava', async () => {
  for (const fields of INVALID) {
    const form = eventFields({ venue: 'Local digitado', ...fields });
    const response = await postForm(t.app, '/organizador/eventos', form, asA);
    assert.equal(response.statusCode, 422, JSON.stringify(fields));
    assert.equal(response.body.match(/class="error"/g)?.length, 1, JSON.stringify(fields));
    if (form.venue) assert.ok(response.body.includes('value="Local digitado"'));
  }
  assert.deepEqual(await storedEvents(), []);
});

test('AC2: edição inválida responde 422, mantém o digitado e os dados', async () => {
  const url = await createAsA();
  const stored = await storedEvents();
  for (const fields of INVALID) {
    const form = eventFields({ venue: 'Local digitado', ...fields });
    const response = await postForm(t.app, `${url}/editar`, form, asA);
    assert.equal(response.statusCode, 422, JSON.stringify(fields));
    assert.equal(response.body.match(/class="error"/g)?.length, 1, JSON.stringify(fields));
    if (form.venue) assert.ok(response.body.includes('value="Local digitado"'));
  }
  assert.deepEqual(await storedEvents(), stored);
});

test('AC4: o dono publica e continua editando', async () => {
  const url = await createAsA();
  assert.match((await get(url, asA)).body, /Publicar evento/);

  for (let i = 0; i < 2; i++) {
    const publish = await postForm(t.app, `${url}/publicar`, {}, asA);
    assert.equal(publish.statusCode, 303);
    assert.equal(publish.headers.location, url);
  }
  const published = await get(url, asA);
  assert.match(published.body, /Publicado/);
  assert.doesNotMatch(published.body, /Publicar evento/);

  const fields = { name: 'Novo nome', price: '50', capacity: '7' };
  const edit = await postForm(t.app, `${url}/editar`, eventFields(fields), asA);
  assert.equal(edit.statusCode, 303);
  assert.equal(edit.headers.location, url);
  const page = (await get(url, asA)).body;
  for (const text of ['Novo nome', 'R$ 50,00', '<dd>7</dd>', 'Publicado']) {
    assert.ok(page.includes(text), text);
  }
});

test('AC5: cancelado fica só para leitura e responde 409 a editar e publicar', async () => {
  const url = await createAsA();
  await t.pool.query('UPDATE events SET published_at = now(), cancelled_at = now()');
  const stored = await storedEvents();

  const page = await get(url, asA);
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /Show no bar/);
  assert.match(page.body, /Cancelado/);
  const invalid = eventFields({ name: '' });
  const rejected = [
    await postForm(t.app, `${url}/editar`, eventFields({ name: 'Outro' }), asA),
    await postForm(t.app, `${url}/editar`, invalid, asA),
    await postForm(t.app, `${url}/publicar`, {}, asA),
  ];
  for (const response of rejected) {
    assert.equal(response.statusCode, 409);
    assert.match(response.body, /class="error"/);
  }
  for (const { body } of [page, ...rejected]) {
    assert.doesNotMatch(body, /action="\/organizador/);
  }
  assert.deepEqual(await storedEvents(), stored);
});

test('X-01-02: o evento de A não existe para B, nem por endereço direto', async () => {
  const url = await createAsA({ name: 'Segredo de A', capacity: '4321', price: '98,76' });
  const stored = await storedEvents();

  assert.match((await get('/organizador', asA)).body, /Segredo de A/);
  const list = await get('/organizador', asB);
  assert.equal(list.statusCode, 200);
  const denied = [
    await get(url, asB),
    await postForm(t.app, `${url}/editar`, eventFields({ name: 'Tomado' }), asB),
    await postForm(t.app, `${url}/editar`, {}, asB),
    await postForm(t.app, `${url}/publicar`, {}, asB),
  ];
  for (const response of denied) assert.equal(response.statusCode, 404);
  for (const { body } of [list, ...denied]) assert.doesNotMatch(body, /Segredo de A|4321|98,76/);
  assert.deepEqual(await storedEvents(), stored);
});

test('X-01-02: participante recebe 403 e visitante vai para o login', async () => {
  const url = await createAsA({ name: 'Segredo de A' });
  const stored = await storedEvents();
  const requests = (cookie: string) => [
    get('/organizador', cookie),
    get('/organizador/eventos/novo', cookie),
    get(url, cookie),
    postForm(t.app, '/organizador/eventos', eventFields(), cookie),
    postForm(t.app, `${url}/editar`, eventFields({ name: 'Tomado' }), cookie),
    postForm(t.app, `${url}/publicar`, {}, cookie),
  ];
  for (const response of await Promise.all(requests(asParticipant))) {
    assert.equal(response.statusCode, 403);
    assert.doesNotMatch(response.body, /Segredo de A/);
  }
  for (const response of await Promise.all(requests(''))) {
    assert.equal(response.statusCode, 303);
    assert.equal(response.headers.location, '/entrar');
    assert.doesNotMatch(response.body, /Segredo de A/);
  }
  assert.deepEqual(await storedEvents(), stored);
});

test('id inexistente ou malformado responde 404', async () => {
  for (const id of [newId('evt'), 'abc', '%00', 'evt_%00', "'", 'x'.repeat(90)]) {
    const url = `/organizador/eventos/${id}`;
    const responses = [
      await get(url, asA),
      await postForm(t.app, `${url}/editar`, eventFields(), asA),
      await postForm(t.app, `${url}/publicar`, {}, asA),
    ];
    for (const response of responses) assert.equal(response.statusCode, 404, id);
  }
});

test('nome e local com HTML aparecem escapados na gestão e na lista', async () => {
  const tag = '"><script>alert(1)</script>';
  const url = await createAsA({ name: tag, venue: tag });
  const rejected = await postForm(
    t.app,
    `${url}/editar`,
    eventFields({ name: tag, price: tag }),
    asA,
  );
  for (const { body } of [await get(url, asA), await get('/organizador', asA), rejected]) {
    assert.ok(body.includes('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!body.includes('<script>'));
  }
});
