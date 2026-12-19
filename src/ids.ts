import { randomInt } from 'node:crypto';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const LENGTH = 16;

export function newId(prefix: string): string {
  let id = `${prefix}_`;
  for (let i = 0; i < LENGTH; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  return id;
}

/** Valida o formato, para que um id malformado vire 404 sem chegar ao banco. */
export function isId(prefix: string, value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith(`${prefix}_`) &&
    /^[0-9a-z]{16}$/.test(value.slice(prefix.length + 1)) &&
    value.length === prefix.length + 1 + LENGTH
  );
}
