# F05. API de parceiros: spec

Critérios: F05-AC1 a AC5, X-01-05, X-02-05 e X-03-05 no [PRD](../../PRD.md). O contrato HTTP é fixo, dado pelo brief.

## Módulo `src/partner-api/`
Plugin Fastify com prefixo `/api/partner`, com tratamento de erro próprio: toda resposta é JSON.

| Rota | Sucesso |
|---|---|
| `GET /events` | 200, lista de `{ id, name, startsAt, priceCents, availableSeats }` |
| `POST /events/:eventId/purchases` | 202, `{ ticketId, code, status: "pending" }` |
| `GET /tickets/:ticketId` | 200, `{ ticketId, code, eventId, status, checkedIn }` |

Os objetos têm exatamente esses campos. `startsAt` sai de `toIsoBrasilia`.

## Ordem das verificações
1. **Chave**, em `onRequest`, antes da leitura do corpo: `X-Api-Key` comparada em tempo constante com `config.partnerApiKey` → 401 `{"error":"unauthorized"}`. Vale também para rota desconhecida sob o prefixo.
2. **Corpo** → 422 `{"error":"invalid_request"}`: JSON malformado, ausente, `Content-Type` não suportado, grande demais, não objeto, campo ausente ou que não seja string, e-mail malformado, cartão sem exatamente 16 dígitos. Campo extra é ignorado.
3. **Evento** → 404 `{"error":"event_not_available"}`: inexistente, id malformado, rascunho ou cancelado.
4. **Vaga** → 409 `{"error":"sold_out"}`.

Corpo inválido em evento inexistente responde 422. Ingresso inexistente ou id malformado responde 404 `{"error":"ticket_not_found"}`. Erro inesperado: 500 `{"error":"internal_error"}`, sem detalhe.

A compra usa só `purchaseTicket`, com canal `partner` e sem usuário. `checkedIn` é verdadeiro se `checked_in_at` está preenchido.

## Provê
Canal `partner` e as três rotas, que F07 verifica após o cancelamento.

## Consome
F01: `config.partnerApiKey`. F02: eventos à venda, `toIsoBrasilia`. F03: `purchaseTicket`, `listOnSaleWithSeats`, `findTicket`.
