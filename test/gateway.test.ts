import assert from 'node:assert/strict';
import { test } from 'node:test';
import { simulateCharge } from '../src/payments/gateway.ts';
import { newTicketCode } from '../src/tickets/code.ts';
import { statusLabel } from '../src/tickets/status.ts';

const card = (ending: string) => `400000000000${ending}`;
const almostOne = () => 1 - Number.EPSILON;

test('AC4: o final do cartão decide a resposta e a faixa de tempo', () => {
  const cases = [
    { ending: '0001', approved: true, min: 2_000, max: 5_000 },
    { ending: '0002', approved: false, min: 2_000, max: 5_000 },
    { ending: '0003', approved: true, min: 30_000, max: 40_000 },
    { ending: '0004', approved: false, min: 30_000, max: 40_000 },
    { ending: '9999', approved: false, min: 2_000, max: 5_000 },
    { ending: '0000', approved: false, min: 2_000, max: 5_000 },
  ];
  for (const { ending, approved, min, max } of cases) {
    const fastest = simulateCharge(card(ending), () => 0);
    const slowest = simulateCharge(card(ending), almostOne);
    assert.equal(fastest.approved, approved, ending);
    assert.equal(slowest.approved, approved, ending);
    assert.ok(fastest.delayMs >= min, ending);
    // Meio segundo de folga para o laço aplicar a resposta.
    assert.ok(slowest.delayMs <= max - 500, ending);
    assert.ok(slowest.delayMs > fastest.delayMs, ending);
  }
});

test('AC1: o código tem 8 caracteres sem ambiguidade e não se repete à toa', () => {
  const codes = Array.from({ length: 2_000 }, newTicketCode);
  for (const code of codes) assert.match(code, /^[A-HJKMNP-Y2-9]{8}$/);
  assert.equal(new Set(codes).size, codes.length);
});

test('os rótulos dos status seguem o vocabulário do PRD', () => {
  assert.deepEqual(
    (['pending', 'confirmed', 'declined', 'cancelled', 'refunded'] as const).map(statusLabel),
    ['Pendente', 'Confirmado', 'Recusado', 'Cancelado', 'Estornado'],
  );
});
