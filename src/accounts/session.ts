import { createHash, randomBytes } from 'node:crypto';
import type { Db } from '../db/pool.ts';

export type Role = 'organizer' | 'participant';
export type User = { id: string; name: string; email: string; role: Role };

export const SESSION_COOKIE = 'catraca_session';
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

// O banco guarda só o resumo: quem lê a tabela não consegue usar as sessões.
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.query('DELETE FROM sessions WHERE expires_at <= now()');
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [hashToken(token), userId, SESSION_SECONDS],
  );
  return token;
}

export async function findSessionUser(db: Db, token: string): Promise<User | null> {
  const { rows } = await db.query<User>(
    `SELECT u.id, u.name, u.email, u.role
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function deleteSession(db: Db, token: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
}
