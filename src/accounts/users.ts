import type { Db } from '../db/pool.ts';
import { newId } from '../ids.ts';
import { hashPassword, verifyPassword } from './password.ts';
import type { User } from './session.ts';

const MIN_PASSWORD = 6;
const MAX_NAME = 200;
const MAX_EMAIL = 254;
const EMAIL = /^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$/; // ASCII visível, com um único @

export type SignUpInput = { name: string; email: string; password: string };
export type FieldErrors = Partial<Record<keyof SignUpInput, string>>;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const isEmail = (value: string) => value.length <= MAX_EMAIL && EMAIL.test(value);

export function validateSignUp({ name, email, password }: SignUpInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!name.trim()) errors.name = 'Informe o nome.';
  else if (name.trim().length > MAX_NAME) errors.name = `Use até ${MAX_NAME} caracteres.`;

  if (!isEmail(normalizeEmail(email))) errors.email = 'Informe um e-mail válido.';
  if (password.length < MIN_PASSWORD) {
    errors.password = `A senha precisa de pelo menos ${MIN_PASSWORD} caracteres.`;
  }
  return errors;
}

/** Cria sempre um participante. Devolve null se o e-mail já está em uso. */
export async function createParticipant(db: Db, input: SignUpInput): Promise<User | null> {
  const { rows } = await db.query<User>(
    `INSERT INTO users (id, name, email, password_hash, role)
     VALUES ($1, $2, $3, $4, 'participant')
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email, role`,
    [
      newId('usr'),
      input.name.trim(),
      normalizeEmail(input.email),
      await hashPassword(input.password),
    ],
  );
  return rows[0] ?? null;
}

// Comparar com um resumo qualquer faz o e-mail inexistente custar o mesmo tempo.
const unknownUserHash = hashPassword('conta inexistente');

export async function authenticate(db: Db, email: string, password: string): Promise<User | null> {
  const { rows } = await db.query<User & { password_hash: string }>(
    'SELECT id, name, email, role, password_hash FROM users WHERE email = $1',
    [normalizeEmail(email)],
  );
  const row = rows[0];
  const valid = await verifyPassword(password, row?.password_hash ?? (await unknownUserHash));
  if (!row || !valid) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}
