import { toDateTimeField } from '../format.ts';
import { formField } from '../http/form.ts';

const MAX_TEXT = 200;
const MAX_CAPACITY = 1_000_000;
const MAX_PRICE_CENTS = 100_000_000;

export type EventInput = {
  name: string;
  startsAt: Date;
  venue: string;
  capacity: number;
  priceCents: number;
};
/** Os campos como digitados, para devolver ao formulário. */
export type EventForm = Record<'name' | 'startsAt' | 'venue' | 'capacity' | 'price', string>;
export type EventErrors = Partial<EventForm>;

type Parsed = { form: EventForm } & (
  | { ok: true; value: EventInput }
  | { ok: false; errors: EventErrors }
);

function textError(value: string, missing: string): string | undefined {
  if (!value) return missing;
  return value.length > MAX_TEXT ? `Use até ${MAX_TEXT} caracteres.` : undefined;
}

/** Lê a data em UTC−03:00. Devolve null se não existe no calendário. */
function parseDateTime(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00-03:00`);
  // O Date aceita 30 de fevereiro e vira março: só vale se voltar ao mesmo texto.
  return Number.isNaN(date.getTime()) || toDateTimeField(date) !== value ? null : date;
}

/**
 * Reais em centavos: `100`, `100,5`, `100.00` ou `1.234,56`. `1.234` é ambíguo
 * (mil ou um e pouco) e por isso não é aceito.
 */
function parsePrice(value: string): number | null {
  const match = /^(\d+|\d{1,3}(?:\.\d{3})+(?=,))(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const [, units = '', decimals = ''] = match;
  return Number(units.replaceAll('.', '')) * 100 + Number(decimals.padEnd(2, '0'));
}

export function parseEventInput(body: unknown, now: Date): Parsed {
  const form: EventForm = {
    name: formField(body, 'name').trim(),
    startsAt: formField(body, 'startsAt').trim(),
    venue: formField(body, 'venue').trim(),
    capacity: formField(body, 'capacity').trim(),
    price: formField(body, 'price').trim(),
  };
  const startsAt = parseDateTime(form.startsAt);
  const capacity = /^\d+$/.test(form.capacity) ? Number(form.capacity) : 0;
  const priceCents = parsePrice(form.price);
  const errors: EventErrors = {};

  const nameError = textError(form.name, 'Informe o nome do evento.');
  if (nameError) errors.name = nameError;
  const venueError = textError(form.venue, 'Informe o local do evento.');
  if (venueError) errors.venue = venueError;

  if (!startsAt) errors.startsAt = 'Informe uma data e hora válidas.';
  else if (startsAt <= now) errors.startsAt = 'A data e hora precisam estar no futuro.';

  if (capacity < 1) errors.capacity = 'Informe um número inteiro maior que zero.';
  else if (capacity > MAX_CAPACITY) errors.capacity = 'A lotação máxima é 1.000.000.';

  if (!priceCents) errors.price = 'Informe um preço maior que zero, como 100,00.';
  else if (priceCents > MAX_PRICE_CENTS) errors.price = 'O preço máximo é R$ 1.000.000,00.';

  if (Object.keys(errors).length > 0 || !startsAt || !priceCents) {
    return { ok: false, form, errors };
  }
  return {
    ok: true,
    form,
    value: { name: form.name, startsAt, venue: form.venue, capacity, priceCents },
  };
}
