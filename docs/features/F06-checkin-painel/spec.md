# F06. Check-in e painel: spec

Critérios: F06-AC1 a AC4, X-01-06, X-02-06 e X-03-06 no [PRD](../../PRD.md).

## Check-in (`src/operations/checkin.ts`)
`checkIn(pool, { eventId, organizerId, code })` → resultado ou null se o evento não é do organizador. Em uma transação com `lockEvent`, avalia nesta ordem:

| Situação | Mensagem |
|---|---|
| Código inexistente ou de outro evento | `Ingresso inválido para este evento` |
| Evento cancelado | `Evento cancelado` |
| Ingresso não confirmado | `Ingresso não confirmado` |
| `checked_in_at` preenchido | `Ingresso já utilizado` |
| Nenhuma das anteriores | `Entrada liberada`, gravando `checked_in_at` |

A trava do evento serializa dois check-ins do mesmo código e o encontro com o cancelamento. O código é aparado e posto em maiúsculas; código vazio ou estranho cai na primeira linha, nunca em 500.

Rota: `POST /organizador/eventos/:id/check-in`, campo `code`. Responde 200 com a própria página de gestão, a mensagem em destaque e o painel já atualizado. A mensagem aparece só como resultado; nenhuma das cinco é citada em ajuda. O campo aparece em evento publicado ou cancelado.

## Painel (`src/operations/dashboard.ts`)
`getDashboard(db, event)` em **uma** consulta com agregados filtrados, para os números serem do mesmo instante:

| Rótulo | Definição |
|---|---|
| Confirmados | `status = confirmed` |
| Pendentes | `status = pending` |
| Check-ins | `status = confirmed` e `checked_in_at` preenchido |
| Vagas disponíveis | `availableSeats(event, pendentes + confirmados)` |
| Receita | soma de `price_cents` dos confirmados, por `formatMoney` |
| Estornados | `status = refunded` |

Vale para todo estado do evento, inclusive rascunho (zeros). Cada número fica em um elemento com rótulo e valor adjacentes (`<dt>`/`<dd>`), com `data-metric` igual a `confirmed`, `pending`, `checkins`, `available`, `revenue` ou `refunded`.

## Provê
Painel e check-in já corretos para evento cancelado, que F07 verifica.

## Consome
F01: `requireRole('organizer')`. F02: página de gestão em seções, `findOwnedEvent`, `lockEvent`, `formatMoney`. F03: `tickets`, `availableSeats`, `purchaseTicket` (nos testes).
