import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type EventForm, parseEventInput } from '../src/events/input.ts';
import { formatDateTime, formatMoney, toDateTimeField, toIsoBrasilia } from '../src/format.ts';

const NOW = new Date('2026-12-05T21:00:00-03:00');
const valid: EventForm = {
  name: 'Show',
  startsAt: '2027-01-05T21:00',
  venue: 'Bar',
  capacity: '100',
  price: '100,00',
};

const parse = (fields: Partial<EventForm>) => parseEventInput({ ...valid, ...fields }, NOW);

function accepted(fields: Partial<EventForm>) {
  const result = parse(fields);
  assert.ok(result.ok, JSON.stringify(result));
  return result.value;
}

function rejected(field: keyof EventForm, values: string[]) {
  for (const value of values) {
    const result = parse({ [field]: value });
    assert.ok(!result.ok, `${field} aceitou "${value}"`);
    assert.deepEqual(Object.keys(result.errors), [field], value);
  }
}

test('AC1: entrada válida é aparada e convertida', () => {
  assert.deepEqual(accepted({ name: '  Show ', venue: ' Bar ' }), {
    name: 'Show',
    startsAt: new Date('2027-01-06T00:00:00Z'),
    venue: 'Bar',
    capacity: 100,
    priceCents: 10_000,
  });
});

test('AC1: preço em reais', () => {
  const prices = {
    100: 10_000,
    '100,00': 10_000,
    '100.00': 10_000,
    '1.234,56': 123_456,
    '1234,5': 123_450,
    '0,01': 1,
    '19,99': 1999,
    '1.000.000,00': 100_000_000,
  };
  for (const [price, cents] of Object.entries(prices)) {
    assert.equal(accepted({ price }).priceCents, cents, price);
  }
  rejected('price', ['', '0', '0,00', '-5', 'abc', '1,234', '1.234', '1,2,3', '12.34,56', '1e3']);
  rejected('price', [',50', '10,', 'R$ 10', '1.000.000,01', '9'.repeat(400), 'Infinity']);
});

test('AC1: lotação é inteiro de 1 a 1.000.000', () => {
  assert.equal(accepted({ capacity: '1' }).capacity, 1);
  assert.equal(accepted({ capacity: '1000000' }).capacity, 1_000_000);
  rejected('capacity', ['', '0', '-1', '+1', '1.5', '1,5', 'abc', '1e2', '0x10', '1000001']);
});

test('AC1: data existe no calendário, em UTC−03:00, e está no futuro', () => {
  assert.equal(
    accepted({ startsAt: '2028-02-29T23:30' }).startsAt.toISOString(),
    '2028-03-01T02:30:00.000Z',
  );
  assert.ok(accepted({ startsAt: '2026-12-05T21:01' }));
  rejected('startsAt', ['2026-12-05T21:00', '2026-12-04T21:00', '0001-01-01T00:00']);
  rejected('startsAt', ['', 'abc', '2027-02-30T10:00', '2027-02-29T10:00', '2027-13-01T10:00']);
  rejected('startsAt', ['2027-01-05T24:00', '2027-01-05T10:60', '2027-01-05', '05/01/2027 10:00']);
});

test('AC1: nome e local não vazios, até 200 caracteres', () => {
  for (const field of ['name', 'venue'] as const) {
    accepted({ [field]: 'x'.repeat(200) });
    rejected(field, ['', '   ', '\0', 'x'.repeat(201)]);
  }
});

test('corpo ausente aponta todos os campos', () => {
  for (const body of [undefined, null, [], {}, { name: ['a'], price: 3 }]) {
    const result = parseEventInput(body, NOW);
    assert.ok(!result.ok);
    assert.equal(Object.keys(result.errors).length, 5);
  }
});

test('dinheiro e data têm um formato só', () => {
  assert.equal(formatMoney(0), 'R$ 0,00');
  assert.equal(formatMoney(5), 'R$ 0,05');
  assert.equal(formatMoney(99_999), 'R$ 999,99');
  assert.equal(formatMoney(123_456), 'R$ 1.234,56');
  assert.equal(formatMoney(123_456_789), 'R$ 1.234.567,89');
  assert.equal(formatDateTime(NOW), '05/12/2026 21:00');
  assert.equal(toIsoBrasilia(NOW), '2026-12-05T21:00:00-03:00');
  assert.equal(toDateTimeField(NOW), '2026-12-05T21:00');
});
