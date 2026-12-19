# F03. Núcleo de venda e gateway: spec

Critérios: F03-AC1 a AC6, X-01-03, X-02-03a, X-02-03b e X-02-03c no [PRD](../../PRD.md).

## Dados
`migrations/003_tickets.sql`:
- `tickets(id text pk, event_id fk, code unique, status check nos cinco valores, channel check in ('web','partner'), buyer_user_id fk null, buyer_email, price_cents check > 0, checked_in_at null, created_at)`, com índice por `(event_id, status)` e por `buyer_user_id`. Restrições: `channel = 'web'` exige `buyer_user_id`, `'partner'` exige nulo; `checked_in_at` só com status `confirmed` ou `refunded`.
- `payment_requests(ticket_id pk fk, approved bool, respond_at timestamptz, settled_at null)`, com índice parcial nos não liquidados. É a fila durável do gateway.

## Garantia de lotação (R07)
`purchaseTicket` roda em uma transação `READ COMMITTED`:
1. `lockEvent` (`FOR UPDATE` na linha do evento);
2. evento inexistente ou fora de venda → `event_not_available`;
3. conta pendentes + confirmados **depois** de obter a trava, em comando separado, para enxergar o que a transação anterior gravou;
4. ocupadas ≥ lotação → `sold_out`;
5. insere o ingresso `pending` com o preço lido sob a trava, e o pedido de pagamento, na mesma transação.

Compras do mesmo evento entram em fila no banco; eventos diferentes não se bloqueiam. A garantia vale para vários processos. Alternativas descartadas: contador de vagas (duplica estado e pode divergir), `SERIALIZABLE` (exige repetição e responde erro em pico) e mutex em memória (não sobrevive a dois processos).

A prova é uma rajada em várias rodadas, pelo núcleo e depois pela API, com contagem de respostas e de linhas no banco.

## Gateway
- `src/payments/gateway.ts`: `simulateCharge(cardNumber, random)` → `{ approved, delayMs }`. Finais 0001 e qualquer outro: 2.000 a 4.300 ms; 0003 e 0004: 30.500 a 39.000 ms. Só 0001 e 0003 aprovam. As margens cobrem o intervalo do laço, para o ingresso mudar **dentro** de 2 a 5 s e 30 a 40 s.
- `delayMs` é multiplicado por `config.gatewayDelayScale`. `respond_at` usa o relógio do banco (`clock_timestamp()`).
- `src/payments/worker.ts`: `settleDuePayments(pool)` aplica as respostas vencidas; `startPaymentWorker(pool)` repete a cada 200 ms, sem sobreposição, sobrevive a erro do banco e devolve `stop()`. Iniciado em `server.ts`, não em `buildApp`.
- Cada resposta: transação, `lockEvent` do evento, trava o pedido não liquidado, `UPDATE tickets ... WHERE status = 'pending'`, marca `settled_at`. Se o ingresso não está mais pendente, só o pedido é liquidado.
- A fila no banco faz a resposta sobreviver a reinício.

## Módulo `src/tickets/`
- `purchaseTicket(pool, gatewayOptions, { eventId, channel, buyerEmail, buyerUserId, cardNumber })` → `{ ok: true, ticket }` ou `{ ok: false, reason: 'invalid_card' | 'event_not_available' | 'sold_out' }`. Cartão: exatamente 16 dígitos ASCII, verificado antes de tudo. O número não é gravado.
- `countOccupied(db, eventId)`; `availableSeats(event, occupied)` (zero se cancelado); `listOnSaleWithSeats(db)`.
- `findTicket(db, ticketId)`; `listTicketsByUser(db, userId)` com o evento, mais recentes primeiro.
- `statusLabel(status)` → rótulo em português.
- Código: 8 caracteres de `ABCDEFGHJKMNPQRSTUVWXY23456789` (sem caracteres ambíguos nem Z), repetindo o sorteio em caso de colisão.

## Integração com F02
- `updateEvent` passa a recusar, sob a trava, lotação menor que `countOccupied`: 422 com mensagem no campo.
- A vitrine e a página do evento mostram as vagas disponíveis.

## Ferramenta de linha de comando
`src/cli/tickets.ts`, para exercitar o núcleo sem canal de venda:
- `buy <eventId> <cartão> [--user <email>]`: sem `--user`, compra como parceiro; imprime JSON;
- `show <ticketId>`: status, preço, canal e usuário;
- `burst <eventId> <cartão> <n>`: n compras simultâneas, imprime a contagem por resultado.

## Provê
Tudo de `src/tickets/` e `src/payments/`. Auxiliar de teste que cria evento publicado, e `settleDuePayments` para não depender de espera.

## Consome
F01: `withTransaction`, `newId`, `config.gatewayDelayScale`, usuários. F02: `lockEvent`, `updateEvent`, `listOnSale`.
