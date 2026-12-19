// Exercita o núcleo de venda sem canal de venda. Uso em `USAGE`.
import { parseArgs } from 'node:util';
import { normalizeEmail } from '../accounts/users.ts';
import { loadConfig } from '../config.ts';
import { createPool } from '../db/pool.ts';
import { type Purchase, purchaseTicket } from '../tickets/purchase.ts';
import { findTicket } from '../tickets/tickets.ts';

const USAGE = `Uso:
  node src/cli/tickets.ts buy <eventId> <cartão> [--user <email>]
  node src/cli/tickets.ts show <ticketId>
  node src/cli/tickets.ts burst <eventId> <cartão> <n>`;
const PARTNER_EMAIL = 'cliente@parceiro.test';

const config = loadConfig(process.env);
const pool = createPool(config.databaseUrl);

const buy = (purchase: Purchase) => purchaseTicket(pool, config, purchase);

async function userIdByEmail(email: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [
    normalizeEmail(email),
  ]);
  if (!rows[0]) throw new Error(`Usuário não encontrado: ${email}`);
  return rows[0].id;
}

async function burst(eventId: string, cardNumber: string, total: number) {
  const purchase: Purchase = {
    eventId,
    channel: 'partner',
    buyerEmail: PARTNER_EMAIL,
    cardNumber,
  };
  const results = await Promise.all(Array.from({ length: total }, () => buy(purchase)));
  const counts: Record<string, number> = {};
  for (const result of results) {
    const key = result.ok ? 'accepted' : result.reason;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

async function run(): Promise<unknown> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { user: { type: 'string' } },
  });
  const [command, id, cardNumber, count] = positionals;
  if (command === 'show' && id !== undefined && cardNumber === undefined) {
    const ticket = await findTicket(pool, id);
    if (!ticket) throw new Error(`Ingresso não encontrado: ${id}`);
    return ticket;
  }
  if (id !== undefined && cardNumber !== undefined) {
    if (command === 'buy' && count === undefined) {
      const { user } = values;
      return user === undefined
        ? buy({ eventId: id, channel: 'partner', buyerEmail: PARTNER_EMAIL, cardNumber })
        : buy({
            eventId: id,
            channel: 'web',
            buyerUserId: await userIdByEmail(user),
            buyerEmail: normalizeEmail(user),
            cardNumber,
          });
    }
    if (command === 'burst' && /^[1-9]\d{0,3}$/.test(count ?? '')) {
      return burst(id, cardNumber, Number(count));
    }
  }
  throw new Error(USAGE);
}

try {
  console.log(JSON.stringify(await run(), null, 2));
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
