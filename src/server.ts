import Fastify from 'fastify';
import { loadConfig } from './config.ts';

const config = loadConfig(process.env);
const app = Fastify();
app.get('/healthz', async () => ({ status: 'ok' }));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close();
  });
}

await app.listen({ host: '0.0.0.0', port: config.port });
