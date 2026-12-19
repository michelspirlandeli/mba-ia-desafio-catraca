import type { User } from '../accounts/session.ts';
import { type Html, html } from '../http/html.ts';
import { errorText } from '../http/layout.ts';
import type { EventWithSeats } from '../tickets/on-sale.ts';

/** O que a página do evento oferece a quem a abre. `error` é a recusa do cartão enviado. */
export function purchaseSection(user: User | null, event: EventWithSeats, error?: string): Html {
  if (event.availableSeats === 0) {
    return html`${errorText(error)}<p class="notice">Ingressos esgotados</p>`;
  }
  if (!user) {
    return html`<p class="notice"><a href="/entrar">Entre</a> ou
      <a href="/cadastro">crie uma conta</a> para comprar.</p>`;
  }
  if (user.role === 'organizer') {
    return html`<p class="notice">Contas de organizador não compram ingressos.</p>`;
  }
  // O número digitado nunca volta para a tela.
  return html`<form class="stack" method="post" action="/eventos/${event.id}/comprar">
      <label for="cardNumber">Número do cartão (16 dígitos)</label>
      <input id="cardNumber" name="cardNumber" inputmode="numeric" autocomplete="off">
      ${errorText(error)}
      <button type="submit">Comprar ingresso</button>
    </form>`;
}
