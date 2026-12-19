# F07. Cancelamento de evento: spec

Critérios: F07-AC1 a AC4 e X-01-07 a X-06-07 no [PRD](../../PRD.md).

## Módulo `src/cancellation/`
`cancelEvent(pool, { eventId, organizerId })` → `cancelled`, `already_cancelled`, `not_published` ou `not_found`. Em **uma** transação:
1. `lockEvent` e posse;
2. rascunho → `not_published`; já cancelado → `already_cancelled`, sem efeito;
3. grava `cancelled_at`;
4. um único `UPDATE` com `CASE`: `confirmed` → `refunded`, `pending` → `cancelled`. `declined` fica como está.

O prazo de 10 s do brief é cumprido na própria requisição: quando ela responde, o evento e todos os ingressos já mudaram juntos. Não há processo em segundo plano que possa atrasar ou falhar no meio.

## Por que as disputas são seguras
Compra, resposta do gateway, check-in, edição e cancelamento travam a mesma linha de evento. Ou a compra termina antes e o cancelamento a alcança, ou ela encontra o evento cancelado. A resposta tardia do gateway exige status `pending` e por isso não altera nada.

`checked_in_at` é mantido no ingresso estornado, como registro. O painel só conta check-in de confirmado, então o número vai a zero.

## Rota
`POST /organizador/eventos/:id/cancelar`: sucesso ou já cancelado → 303 para a gestão; rascunho → 409; de outro organizador ou inexistente → 404. O botão só aparece em evento publicado, com aviso de que é irreversível, e sem diálogo de JavaScript. A gestão de evento cancelado mostra o painel e não oferece editar, publicar nem cancelar.

## Provê
Evento cancelado em todos os canais.

## Consome
F01: `requireRole`. F02: `lockEvent`, bloqueio de edição e publicação, `listOnSale`. F03: `tickets`, `settleDuePayments`, `purchaseTicket`. F04: página do evento e "Meus ingressos". F05: as três rotas. F06: painel e check-in.
