import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { newId } from '../src/ids.ts';
import { createTestApp, type TestApp } from './helpers.ts';

const API_KEY = 'catraca-parceiro-dev-key';

let t: TestApp;
before(async () => {
  t = await createTestApp();
});
after(() => t.close());

const ROUTES = [
  ['GET', '/events'],
  ['POST', `/events/${newId('evt')}/purchases`],
  ['GET', `/tickets/${newId('tkt')}`],
] as const;

test('AC1: sem chave ou com chave errada, as três rotas respondem 401', async () => {
  const keys = [undefined, '', 'errada', `${API_KEY}x`, API_KEY.toUpperCase()];
  const bodies = [
    undefined,
    { type: 'application/json', payload: '{quebrado' },
    { type: 'application/json', payload: JSON.stringify({ buyerEmail: 'x' }) },
    { type: 'application/xml', payload: '<a/>' },
    { type: 'application/json', payload: 'x'.repeat(2 * 1024 * 1024) },
  ];
  const others = [
    ['GET', '/nao-existe'],
    ['GET', '/tickets/%zz'],
  ] as const;
  for (const [method, path] of [...ROUTES, ...others]) {
    for (const key of keys) {
      for (const body of method === 'POST' ? bodies : [undefined]) {
        const response = await t.app.inject({
          method,
          url: `/api/partner${path}`,
          headers: {
            ...(key !== undefined && { 'x-api-key': key }),
            ...(body && { 'content-type': body.type }),
          },
          payload: body?.payload,
        });
        const label = `${method} ${path} ${key} ${body?.type}`;
        assert.equal(response.statusCode, 401, label);
        assert.match(response.headers['content-type'] as string, /^application\/json/);
        assert.equal(response.body, '{"error":"unauthorized"}', label);
      }
    }
  }
});

test('rota desconhecida sob o prefixo responde 404 em JSON; fora dele, em HTML', async () => {
  const headers = { 'x-api-key': API_KEY };
  const inside = await t.app.inject({ url: '/api/partner/nao-existe', headers });
  assert.equal(inside.statusCode, 404);
  assert.deepEqual(inside.json(), { error: 'not_found' });
  for (const url of ['/api/outra', '/eventos/%zz', '/eventos/%ff?x=1']) {
    const outside = await t.app.inject({ url, headers });
    assert.equal(outside.statusCode, 404, url);
    assert.match(outside.body, /Página não encontrada/);
  }
});
