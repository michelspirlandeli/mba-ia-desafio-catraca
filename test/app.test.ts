import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestApp, type TestApp } from './helpers.ts';

let t: TestApp;

before(async () => {
  t = await createTestApp();
  t.app.get('/falha', async () => {
    throw new Error('segredo do banco');
  });
});
after(() => t.close());

test('endereço inexistente responde 404 em HTML genérico', async () => {
  const response = await t.app.inject('/nao-existe');
  assert.equal(response.statusCode, 404);
  assert.match(response.headers['content-type'] as string, /text\/html/);
  assert.match(response.body, /Página não encontrada/);
});

test('erro inesperado responde 500 sem vazar detalhe', async () => {
  const response = await t.app.inject('/falha');
  assert.equal(response.statusCode, 500);
  assert.match(response.body, /Erro inesperado/);
  assert.doesNotMatch(response.body, /segredo/);
});

test('a página inicial responde 200 sem cache', async () => {
  const response = await t.app.inject('/');
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['cache-control'], 'no-store');
});
