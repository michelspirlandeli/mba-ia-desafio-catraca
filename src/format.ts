// Formatação de dinheiro e data. O produto usa sempre UTC−03:00, sem horário de verão.
const BRASILIA_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Data e hora de Brasília no formato ISO, sem indicação de fuso. */
const brasiliaIso = (date: Date) => new Date(date.getTime() - BRASILIA_OFFSET_MS).toISOString();

/** 123456 → `1.234,56` */
export function formatAmount(cents: number): string {
  const digits = String(cents).padStart(3, '0');
  const units = digits.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, '.');
  return `${units},${digits.slice(-2)}`;
}

/** 123456 → `R$ 1.234,56`, com espaço comum. */
export const formatMoney = (cents: number) => `R$ ${formatAmount(cents)}`;

/** `05/12/2026 21:00` */
export function formatDateTime(date: Date): string {
  const [day = '', time = ''] = brasiliaIso(date).split('T');
  return `${day.split('-').reverse().join('/')} ${time.slice(0, 5)}`;
}

/** `2026-12-05T21:00:00-03:00` */
export const toIsoBrasilia = (date: Date) => `${brasiliaIso(date).slice(0, 19)}-03:00`;

/** `2026-12-05T21:00`, o formato do campo `datetime-local`. */
export const toDateTimeField = (date: Date) => brasiliaIso(date).slice(0, 16);
