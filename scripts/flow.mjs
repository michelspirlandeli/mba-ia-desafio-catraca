#!/usr/bin/env node
// Fluxo do avaliador, passos 2 a 16, em caixa-preta: só HTTP contra o produto de pé.
// Uso: npm run flow
// Exige o gateway no tempo padrão. Os eventos independentes correm ao mesmo tempo (cerca de 1 min).
const WEB = process.env.CATRACA_URL ?? `http://localhost:${process.env.CATRACA_PORT ?? 3000}`;
const KEY = process.env.PARTNER_API_KEY ?? 'catraca-parceiro-dev-key';
const OK = '4000000000000001',
  SLOW_OK = '4000000000000003',
  SLOW_NO = '4000000000000004';
const run = Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0,
  checks = 0;
function check(step, what, actual, expected) {
  checks++;
  const ok =
    typeof expected === 'function'
      ? Boolean(expected(actual))
      : JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(
    `${ok ? 'ok   ' : 'FALHA'} [passo ${step}] ${what}${ok ? '' : `\n        obtido:   ${JSON.stringify(actual)}\n        esperado: ${typeof expected === 'function' ? expected : JSON.stringify(expected)}`}`,
  );
}

class Browser {
  cookies = new Map();
  async request(path, form) {
    const res = await fetch(new URL(path, WEB), {
      method: form ? 'POST' : 'GET',
      redirect: 'manual',
      headers: {
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [k, ...v] = c.split(';')[0].split('=');
      this.cookies.set(k, v.join('='));
    }
    return { status: res.status, location: res.headers.get('location'), html: await res.text() };
  }
  get(path) {
    return this.request(path);
  }
  post(path, form = {}) {
    return this.request(path, form);
  }
  async login(email, password) {
    const r = await this.post('/entrar', { email, password });
    if (r.status !== 303) throw new Error(`login ${email}: ${r.status}`);
    return this;
  }
}
async function api(path, { method = 'GET', body, key = KEY } = {}) {
  const res = await fetch(`${WEB}/api/partner${path}`, {
    method,
    headers: {
      ...(key ? { 'x-api-key': key } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}
const buy = (id, cardNumber, buyerEmail = 't@example.com') =>
  api(`/events/${id}/purchases`, { method: 'POST', body: { buyerEmail, cardNumber } });
const listed = async (id) => (await api('/events')).json.find((e) => e.id === id);
const status = async (id) => (await api(`/tickets/${id}`)).json.status;
async function until(fn, wanted, ms) {
  const end = Date.now() + ms;
  let v;
  do {
    v = await fn();
    if (v === wanted) return v;
    await sleep(200);
  } while (Date.now() < end);
  return v;
}
const local = (days) => new Date(Date.now() + days * 864e5 - 3 * 36e5).toISOString().slice(0, 16);
const eventForm = (name, capacity, price, startsAt = local(31)) => ({
  name,
  venue: 'Porão',
  capacity: String(capacity),
  price,
  startsAt,
});
const metrics = (html) =>
  Object.fromEntries(
    [...html.matchAll(/data-metric="(\w+)"[^>]*>\s*([^<]*?)\s*</g)].map((m) => [m[1], m[2]]),
  );
const panel = async (b, url) => metrics((await b.get(url)).html);
const M = (confirmed, pending, checkins, available, revenue, refunded) => ({
  confirmed: `${confirmed}`,
  pending: `${pending}`,
  checkins: `${checkins}`,
  available: `${available}`,
  revenue,
  refunded: `${refunded}`,
});
const samePanel = (want) => (got) => Object.keys(want).every((k) => got[k] === want[k]);
async function create(b, form, publish = true) {
  const r = await b.post('/organizador/eventos', form);
  if (r.status !== 303) throw new Error(`criar ${form.name}: ${r.status}`);
  const id = r.location.split('/').pop();
  if (publish) await b.post(`${r.location}/publicar`);
  return { id, url: r.location };
}
const MSGS = [
  'Entrada liberada',
  'Ingresso já utilizado',
  'Ingresso não confirmado',
  'Ingresso inválido para este evento',
  'Evento cancelado',
];
const checkIn = async (b, url, code) => {
  const { html } = await b.post(`${url}/check-in`, { code });
  return { msgs: MSGS.filter((m) => html.includes(m)), html };
};

const A = await new Browser().login('organizador.a@catraca.test', 'catraca-a-123');
const B = await new Browser().login('organizador.b@catraca.test', 'catraca-b-123');
const P = await new Browser().login('participante@catraca.test', 'catraca-p-123');
const anon = new Browser();

async function chainE1() {
  const name = `E1-${run}`;
  const e1 = await create(A, eventForm(name, 2, '100,00'), false);
  check(2, 'rascunho fora da vitrine', (await anon.get('/')).html.includes(name), false);
  check(2, 'rascunho fora da API', await listed(e1.id), undefined);
  const past = await A.post(
    '/organizador/eventos',
    eventForm(`ontem-${run}`, 2, '100,00', local(-1)),
  );
  check(
    3,
    'data de ontem rejeitada',
    [past.status, (await A.get('/organizador')).html.includes(`ontem-${run}`)],
    [422, false],
  );
  await A.post(`${e1.url}/publicar`);
  check(4, 'publicado na vitrine', (await anon.get('/')).html.includes(name), true);
  const l = await listed(e1.id);
  check(
    4,
    'listagem da API',
    [l?.availableSeats, l?.priceCents, Object.keys(l ?? {}).sort()],
    [2, 10000, ['availableSeats', 'id', 'name', 'priceCents', 'startsAt']],
  );

  const N = new Browser();
  const reg = await N.post('/cadastro', {
    name: 'Nova Pessoa',
    email: `nova-${run}@example.com`,
    password: 'senha-123',
  });
  check(5, 'cadastro pela interface', reg.status, 303);
  const t1 = Date.now();
  const bought = await N.post(`/eventos/${e1.id}/comprar`, { cardNumber: OK });
  const mine = (await N.get('/meus-ingressos')).html;
  check(
    5,
    'compra web nasce pendente',
    [bought.status, mine.includes(name), /pendente/i.test(mine)],
    [303, true, true],
  );
  const C1 = mine.match(/\b[A-HJ-NP-Y2-9]{8}\b/)?.[0];
  check(5, 'código visível', C1, (c) => c?.length === 8);
  await until(
    async () => /confirmado/i.test((await N.get('/meus-ingressos')).html),
    true,
    5000 - (Date.now() - t1),
  );
  check(
    5,
    'confirmado em até 5 s',
    /confirmado/i.test((await N.get('/meus-ingressos')).html) && Date.now() - t1 < 5600,
    true,
  );

  const t2At = Date.now();
  const T2 = await buy(e1.id, SLOW_NO, 't2@example.com');
  check(
    6,
    'compra pela API',
    [T2.status, T2.json.status, Object.keys(T2.json).sort()],
    [202, 'pending', ['code', 'status', 'ticketId']],
  );
  check(6, 'vagas 0', (await listed(e1.id))?.availableSeats, 0);
  check(7, 'sold_out', await buy(e1.id, OK), { status: 409, json: { error: 'sold_out' } });
  check(
    7,
    'vitrine esgotada',
    (await N.get(`/eventos/${e1.id}`)).html.includes('Ingressos esgotados'),
    true,
  );
  await sleep(29000 - (Date.now() - t2At));
  check(7, 'ainda pendente aos 29 s', await status(T2.json.ticketId), 'pending');
  await sleep(45000 - (Date.now() - t2At));
  check(
    8,
    'T2 recusado e vaga devolvida',
    [await status(T2.json.ticketId), (await listed(e1.id))?.availableSeats],
    ['declined', 1],
  );
  const T3 = await buy(e1.id, OK);
  check(
    8,
    'T3 confirmado em até 5 s',
    await until(() => status(T3.json.ticketId), 'confirmed', 5000),
    'confirmed',
  );

  check(
    9,
    'reduzir lotação para 1 rejeitado',
    (await A.post(`${e1.url}/editar`, eventForm(name, 1, '100,00'))).status,
    422,
  );
  check(
    9,
    'preço 150 e lotação 3 aceitos',
    (await A.post(`${e1.url}/editar`, eventForm(name, 3, '150,00'))).status,
    303,
  );
  const T4 = await buy(e1.id, OK);
  await until(() => status(T4.json.ticketId), 'confirmed', 5000);
  check(9, 'painel', await panel(A, e1.url), samePanel(M(3, 0, 0, 0, 'R$ 350,00', 0)));

  check(10, 'C1', (await checkIn(A, e1.url, C1)).msgs, ['Entrada liberada']);
  check(10, 'C1 de novo', (await checkIn(A, e1.url, C1)).msgs, ['Ingresso já utilizado']);
  check(10, 'C2', (await checkIn(A, e1.url, T2.json.code)).msgs, ['Ingresso não confirmado']);
  check(10, 'ZZZZZZZZ', (await checkIn(A, e1.url, 'ZZZZZZZZ')).msgs, [
    'Ingresso inválido para este evento',
  ]);
  check(10, 'Check-ins 1', (await panel(A, e1.url)).checkins, '1');

  check(11, 'lista de B sem E1', (await B.get('/organizador')).html.includes(name), false);
  for (const [who, b, want] of [
    ['B', B, 404],
    ['participante', P, 403],
    ['deslogado', anon, 303],
  ]) {
    const r = await b.get(e1.url);
    check(
      11,
      `gestão de E1 para ${who}`,
      [r.status, r.html.includes(name), r.html.includes('data-metric'), r.html.includes(C1)],
      [want, false, false, false],
    );
  }
  const e2 = await create(B, eventForm(`E2-${run}`, 1, '20,00'));
  const T = await buy(e2.id, OK);
  check(11, 'C3 no check-in de E1', (await checkIn(A, e1.url, T.json.code)).msgs, [
    'Ingresso inválido para este evento',
  ]);
}

async function chainE3() {
  const name = `E3-${run}`;
  const e3 = await create(A, eventForm(name, 5, '50,00'));
  const at = Date.now();
  const T5 = await buy(e3.id, SLOW_OK),
    T6 = await buy(e3.id, OK);
  check(
    12,
    'T6 confirmado',
    await until(() => status(T6.json.ticketId), 'confirmed', 5000),
    'confirmed',
  );
  check(12, 'cancelar E3', (await A.post(`${e3.url}/cancelar`)).status, 303);
  const both = async () => `${await status(T6.json.ticketId)},${await status(T5.json.ticketId)}`;
  check(
    13,
    'T6 refunded e T5 cancelled em até 10 s',
    await until(both, 'refunded,cancelled', 10000),
    'refunded,cancelled',
  );
  check(
    13,
    'fora da vitrine e da API',
    [(await anon.get('/')).html.includes(name), await listed(e3.id)],
    [false, undefined],
  );
  check(13, 'compra responde 404', await buy(e3.id, OK), {
    status: 404,
    json: { error: 'event_not_available' },
  });
  check(
    13,
    'gestão não permite editar',
    [
      (await A.get(e3.url)).html.includes('/editar'),
      (await A.post(`${e3.url}/editar`, eventForm('mudou', 9, '9,00'))).status,
      (await A.post(`${e3.url}/publicar`)).status,
    ],
    [false, 409, 409],
  );
  await sleep(45000 - (Date.now() - at));
  check(14, 'resposta tardia não muda nada', await both(), 'refunded,cancelled');
  check(14, 'C6 no check-in', (await checkIn(A, e3.url, T6.json.code)).msgs, ['Evento cancelado']);
  check(14, 'painel', await panel(A, e3.url), samePanel(M(0, 0, 0, 0, 'R$ 0,00', 1)));
}

async function burst(label) {
  const ev = await create(A, eventForm(`${label}-${run}`, 5, '10,00'));
  const all = await Promise.all(
    Array.from({ length: 30 }, (_, i) => buy(ev.id, OK, `carga${i}@example.com`)),
  );
  check(
    15,
    `${label}: 5 x 202 e 25 x 409`,
    [
      all.filter((r) => r.status === 202).length,
      all.filter((r) => r.status === 409 && r.json.error === 'sold_out').length,
    ],
    [5, 25],
  );
  await until(async () => (await panel(A, ev.url)).confirmed, '5', 10000);
  check(15, `${label}: painel`, await panel(A, ev.url), samePanel(M(5, 0, 0, 0, 'R$ 50,00', 0)));
}

async function contract() {
  const ev = await create(A, eventForm(`E6-${run}`, 5, '10,00'));
  const unauthorized = { status: 401, json: { error: 'unauthorized' } };
  for (const key of [null, 'errada']) {
    check(16, `401 na listagem (${key})`, await api('/events', { key }), unauthorized);
    check(
      16,
      `401 na compra (${key})`,
      await api(`/events/${ev.id}/purchases`, {
        method: 'POST',
        key,
        body: { buyerEmail: 'a@b.co', cardNumber: OK },
      }),
      unauthorized,
    );
    check(16, `401 na consulta (${key})`, await api('/tickets/x', { key }), unauthorized);
  }
  check(16, 'cartão 123', await buy(ev.id, '123'), {
    status: 422,
    json: { error: 'invalid_request' },
  });
  check(16, 'ingresso inexistente', await api('/tickets/inexistente'), {
    status: 404,
    json: { error: 'ticket_not_found' },
  });
}

const results = await Promise.allSettled([
  chainE1(),
  chainE3(),
  contract(),
  (async () => {
    for (const l of ['E4', 'E5', 'E5b', 'E5c', 'E5d']) await burst(l);
  })(),
]);
for (const r of results)
  if (r.status === 'rejected') {
    failures++;
    console.error('ERRO', r.reason);
  }
console.log(`\n${checks - failures}/${checks} verificações passaram`);
process.exit(failures ? 1 : 0);
