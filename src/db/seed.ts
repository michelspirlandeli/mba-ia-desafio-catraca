import { hashPassword } from '../accounts/password.ts';
import { loadConfig } from '../config.ts';
import { newId } from '../ids.ts';
import { createPool, type Db } from './pool.ts';

export const SEED_USERS = {
  organizerA: {
    name: 'Organizador A',
    email: 'organizador.a@catraca.test',
    password: 'catraca-a-123',
    role: 'organizer',
  },
  organizerB: {
    name: 'Organizador B',
    email: 'organizador.b@catraca.test',
    password: 'catraca-b-123',
    role: 'organizer',
  },
  participant: {
    name: 'Participante',
    email: 'participante@catraca.test',
    password: 'catraca-p-123',
    role: 'participant',
  },
} as const;

/** Cria as contas iniciais ou restaura nome, senha e papel das existentes. */
export async function seed(db: Db): Promise<void> {
  const users = await Promise.all(
    Object.values(SEED_USERS).map(async (user) => ({
      ...user,
      hash: await hashPassword(user.password),
    })),
  );
  for (const user of users) {
    await db.query(
      `INSERT INTO users (id, name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE
       SET name = excluded.name, password_hash = excluded.password_hash, role = excluded.role`,
      [newId('usr'), user.name, user.email, user.hash, user.role],
    );
  }
}

if (import.meta.main) {
  const pool = createPool(loadConfig(process.env).databaseUrl);
  try {
    await seed(pool);
    console.log('Seed carregada.');
  } finally {
    await pool.end();
  }
}
