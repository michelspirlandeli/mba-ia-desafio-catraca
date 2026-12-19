import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import type { EventForm } from '../src/events/input.ts';
import { formatDateTime } from '../src/format.ts';
import { newId } from '../src/ids.ts';
import { createTestApp, eventFields, login, postForm, type TestApp } from './helpers.ts';

let t: TestApp;
let organizer: string;
before(async () => {
  t = await createTestApp();
  const { email, password } = SEED_USERS.organizerA;
  organizer = await login(t.app, email, password);
});
after(() => t.close());

async function create(fields: Partial<EventForm>) {
  const response = await postForm(t.app, '/organizador/eventos', eventFields(fields), organizer);
  const management = String(response.headers.location);
  const id = management.split('/').at(-1) as string;
  return { id, management, page: `/eventos/${id}` };
}

/** Confere se o visitante vê ou não o evento na vitrine e na página própria. */
async function assertVisible(page: string, name: string, visible: boolean) {
  const storefront = await t.app.inject('/');
  assert.equal(storefront.statusCode, 200);
  assert.equal(storefront.body.includes(name), visible);
  assert.equal(storefront.body.includes(`href="${page}"`), visible);
  const response = await t.app.inject(page);
  assert.equal(response.statusCode, visible ? 200 : 404);
  assert.equal(response.body.includes(name), visible);
}

test('AC3 e AC5: o evento só aparece entre a publicação e o cancelamento', async () => {
  const fields = eventFields({ name: 'Festa Única', venue: 'Galpão 7', price: '1.234,56' });
  const { id, management, page } = await create(fields);
  await assertVisible(page, 'Festa Única', false);

  await postForm(t.app, `${management}/publicar`, {}, organizer);
  await assertVisible(page, 'Festa Única', true);
  const date = formatDateTime(new Date(`${fields.startsAt}:00-03:00`));
  for (const url of ['/', page]) {
    const { body } = await t.app.inject(url);
    for (const text of [date, 'Galpão 7', 'R$ 1.234,56']) assert.ok(body.includes(text), text);
  }

  const edited = eventFields({ name: 'Festa Mudada', price: '80' });
  await postForm(t.app, `${management}/editar`, edited, organizer);
  await assertVisible(page, 'Festa Mudada', true);
  assert.ok((await t.app.inject('/')).body.includes('R$ 80,00'));

  await t.pool.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [id]);
  await assertVisible(page, 'Festa Mudada', false);
});

test('AC3: a vitrine ordena por data', async () => {
  const later = await create({ name: 'Depois', startsAt: '2098-02-01T20:00' });
  const sooner = await create({ name: 'Antes', startsAt: '2098-01-01T20:00' });
  for (const { management } of [later, sooner]) {
    await postForm(t.app, `${management}/publicar`, {}, organizer);
  }
  const { body } = await t.app.inject('/');
  assert.ok(body.indexOf(sooner.page) < body.indexOf(later.page));
});

test('página de evento inexistente ou malformada responde 404', async () => {
  for (const id of [newId('evt'), 'abc', '%00', 'evt_%00']) {
    assert.equal((await t.app.inject(`/eventos/${id}`)).statusCode, 404, id);
  }
});

test('nome e local com HTML aparecem escapados', async () => {
  const tag = '<script>alert(1)</script>';
  const { management, page } = await create({ name: tag, venue: tag });
  await postForm(t.app, `${management}/publicar`, {}, organizer);
  for (const url of ['/', page]) {
    const { body } = await t.app.inject(url);
    assert.ok(body.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!body.includes('<script>'));
  }
});
