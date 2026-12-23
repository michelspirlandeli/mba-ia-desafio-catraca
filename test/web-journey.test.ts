import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { SEED_USERS } from '../src/db/seed.ts';
import { settleDuePayments } from '../src/payments/worker.ts';
import { createTestApp, eventFields, login, postForm, type TestApp } from './helpers.ts';
import { APPROVED, buyOnWeb, DECLINED, getPage, shownTickets, signUp } from './participants.ts';

const SOLD_OUT = 'Ingressos esgotados';

let t: TestApp;
let organizer: string;
before(async () => {
  // Escala zero: a resposta vence na hora e só é aplicada quando o teste manda.
  t = await createTestApp({ gatewayDelayScale: 0 });
  const { email, password } = SEED_USERS.organizerA;
  organizer = await login(t.app, email, password);
});
after(() => t.close());

/** Cria um rascunho de lotação 1 pela área do organizador. */
async function createDraft(name: string) {
  const fields = eventFields({ name, capacity: '1' });
  const response = await postForm(t.app, '/organizador/eventos', fields, organizer);
  const management = String(response.headers.location);
  return { management, eventId: management.split('/').at(-1) as string };
}
const publish = (management: string) => postForm(t.app, `${management}/publicar`, {}, organizer);

test('X-01-04, X-02-04 e X-03-04: da publicação ao ingresso confirmado', async () => {
  const buyer = await signUp(t.app);
  const other = await signUp(t.app);
  const { management, eventId } = await createDraft('Show novo');
  const page = `/eventos/${eventId}`;

  assert.equal((await getPage(t.app, page, buyer.cookie)).statusCode, 404);
  assert.equal((await buyOnWeb(t.app, eventId, buyer.cookie)).statusCode, 404);
  assert.deepEqual(await shownTickets(t.app, buyer.cookie), []);

  await publish(management);
  assert.ok((await getPage(t.app, '/', buyer.cookie)).body.includes(`href="${page}"`));
  assert.equal((await buyOnWeb(t.app, eventId, buyer.cookie, APPROVED)).statusCode, 303);
  const [pending] = await shownTickets(t.app, buyer.cookie);
  assert.equal(pending?.event, 'Show novo');
  assert.equal(pending?.status, 'Pendente');

  await settleDuePayments(t.pool);
  assert.deepEqual(await shownTickets(t.app, buyer.cookie), [{ ...pending, status: 'Confirmado' }]);
  assert.deepEqual(await shownTickets(t.app, other.cookie), []);
  assert.ok((await getPage(t.app, page, other.cookie)).body.includes(SOLD_OUT));
});

test('X-03-04: a recusa aparece no ingresso e devolve a vaga à página do evento', async () => {
  const buyer = await signUp(t.app);
  const other = await signUp(t.app);
  const { management, eventId } = await createDraft('Show recusado');
  await publish(management);

  await buyOnWeb(t.app, eventId, buyer.cookie, DECLINED);
  assert.equal((await buyOnWeb(t.app, eventId, other.cookie)).statusCode, 409);

  await settleDuePayments(t.pool);
  assert.equal((await shownTickets(t.app, buyer.cookie))[0]?.status, 'Recusado');
  const { body } = await getPage(t.app, `/eventos/${eventId}`, other.cookie);
  assert.ok(!body.includes(SOLD_OUT));
  assert.ok(body.includes('name="cardNumber"'));
  assert.equal((await buyOnWeb(t.app, eventId, other.cookie)).statusCode, 303);
});
