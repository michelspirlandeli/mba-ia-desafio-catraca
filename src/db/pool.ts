import pg from 'pg';

/** Aceita o pool ou o cliente de uma transação em andamento. */
export type Db = Pick<pg.ClientBase, 'query'>;
export type { Pool, PoolClient } from 'pg';

export function createPool(url: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  // Sem este ouvinte, a queda de uma conexão ociosa derrubaria o processo.
  pool.on('error', (error) => console.error('Conexão ociosa com o banco caiu:', error.message));
  return pool;
}

export async function withTransaction<T>(
  pool: pg.Pool,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError: Error) => {
      broken = rollbackError;
    });
    throw error;
  } finally {
    // Conexão que não conseguiu desfazer é descartada, não volta ao pool.
    client.release(broken);
  }
}
