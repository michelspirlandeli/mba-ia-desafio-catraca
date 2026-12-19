import { setTimeout as sleep } from 'node:timers/promises';
import { type Pool, withTransaction } from '../db/pool.ts';
import { lockEvent } from '../events/events.ts';

const INTERVAL_MS = 200;
const PARALLEL_EVENTS = 4;
// Um evento travado por muito tempo adia só as próprias respostas.
const LOCK_TIMEOUT = '500ms';
const LOCK_NOT_AVAILABLE = '55P03';

type DueRequest = { ticketId: string; eventId: string };

/** Aplica uma resposta. Devolve false se outra execução já a tinha liquidado. */
function settle(pool: Pool, { ticketId, eventId }: DueRequest): Promise<boolean> {
  return withTransaction(pool, async (client) => {
    await client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT}'`);
    await lockEvent(client, eventId);
    const { rows } = await client.query<{ approved: boolean }>(
      `SELECT approved FROM payment_requests
       WHERE ticket_id = $1 AND settled_at IS NULL FOR UPDATE`,
      [ticketId],
    );
    if (!rows[0]) return false;
    // Ingresso que já saiu de pendente fica como está; só o pedido é liquidado.
    await client.query(`UPDATE tickets SET status = $2 WHERE id = $1 AND status = 'pending'`, [
      ticketId,
      rows[0].approved ? 'confirmed' : 'declined',
    ]);
    await client.query(
      'UPDATE payment_requests SET settled_at = clock_timestamp() WHERE ticket_id = $1',
      [ticketId],
    );
    return true;
  });
}

/**
 * Aplica as respostas do gateway que já venceram e devolve quantas aplicou. Cada
 * uma tem a própria transação: a que falha é registrada no log e fica para a
 * próxima vez, sem prender as outras.
 */
export async function settleDuePayments(pool: Pool): Promise<number> {
  const { rows } = await pool.query<DueRequest>(
    `SELECT tickets.id AS "ticketId", tickets.event_id AS "eventId"
     FROM payment_requests JOIN tickets ON tickets.id = ticket_id
     WHERE settled_at IS NULL AND respond_at <= clock_timestamp()
     ORDER BY respond_at`,
  );
  // Respostas do mesmo evento disputam a mesma trava; eventos diferentes andam juntos.
  const queues = Map.groupBy(rows, ({ eventId }) => eventId).values();
  let settled = 0;
  const settleQueues = async () => {
    for (const queue of queues) {
      for (const request of queue) {
        try {
          if (await settle(pool, request)) settled++;
        } catch (error) {
          const { code, message } = error as Error & { code?: string };
          console.error(`Resposta do gateway para ${request.ticketId} não aplicada: ${message}`);
          if (code === LOCK_NOT_AVAILABLE) break;
        }
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_EVENTS }, settleQueues));
  return settled;
}

/** Aplica as respostas vencidas a cada 200 ms, uma rodada por vez, até o `stop()`. */
export function startPaymentWorker(pool: Pool): { stop: () => Promise<void> } {
  const stopping = new AbortController();
  const { signal } = stopping;
  const run = async () => {
    let failing = false;
    while (!signal.aborted) {
      try {
        await settleDuePayments(pool);
        failing = false;
      } catch (error) {
        // Banco fora do ar: registra uma vez e continua tentando.
        if (!failing) console.error('Gateway sem acesso ao banco:', (error as Error).message);
        failing = true;
      }
      await sleep(INTERVAL_MS, undefined, { signal }).catch(() => {});
    }
  };
  const running = run();
  return {
    stop: () => {
      stopping.abort();
      return running;
    },
  };
}
