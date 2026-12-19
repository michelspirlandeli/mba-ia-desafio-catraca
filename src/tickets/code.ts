import { randomInt } from 'node:crypto';

// Sem caracteres que se confundem na leitura (I, L, O, 0, 1) nem Z.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXY23456789';
const LENGTH = 8;

export function newTicketCode(): string {
  let code = '';
  for (let i = 0; i < LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}
