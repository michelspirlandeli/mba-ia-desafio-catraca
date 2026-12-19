import Fastify from 'fastify';
import { loadConfig } from './config.ts';
import { migrate } from './db/migrate.ts';
import { createPool } from './db/pool.ts';
import { seed } from './db/seed.ts';

const config = loadConfig(process.env);
const pool = createPool(config.databaseUrl);
const app = Fastify();
app.get('/healthz', async () => ({ status: 'ok' }));

await migrate(pool);
await seed(pool);
await app.listen({ host: '0.0.0.0', port: config.port });
console.log(`Catraca escutando na porta ${config.port}`);

async function shutdown(): Promise<void> {
  await app.close();
  await pool.end();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
