export type Charge = { approved: boolean; delayMs: number };

// As faixas do brief são 2 a 5 s e 30 a 40 s. A folga no fim cobre o intervalo do
// laço e a fila de respostas, para o ingresso mudar dentro da faixa.
const FAST = { min: 2_000, max: 4_300 };
const SLOW = { min: 30_500, max: 39_000 };

/** Decide a resposta pelo final do cartão. Final não listado é recusado. */
export function simulateCharge(cardNumber: string, random: () => number = Math.random): Charge {
  const ending = cardNumber.slice(-4);
  const { min, max } = ending === '0003' || ending === '0004' ? SLOW : FAST;
  return {
    approved: ending === '0001' || ending === '0003',
    delayMs: min + random() * (max - min),
  };
}
