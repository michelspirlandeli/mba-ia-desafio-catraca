# F02. Eventos e vitrine: spec

Critérios: F02-AC1 a AC5 e X-01-02 no [PRD](../../PRD.md).

## Dados
`migrations/002_events.sql`: `events(id text pk, organizer_id fk users, name, starts_at timestamptz, venue, capacity int check >= 1, price_cents int check > 0, published_at null, cancelled_at null, created_at)`. O estado é derivado: cancelado se `cancelled_at`; senão publicado se `published_at`; senão rascunho.

## Módulo `src/events/`
- `lockEvent(client, eventId)` → evento ou null, com `SELECT ... FOR UPDATE`. É o ponto de serialização de **toda** operação sobre o evento e seus ingressos.
- `parseEventInput(body, now)` → valor ou erros por campo. Nome e local aparados, não vazios, até 200 caracteres. Lotação: só dígitos, 1 a 1.000.000. Preço em reais: aceita `100`, `100,00`, `100.00` e `1.234,56`, até 2 casas, máximo R$ 1.000.000,00. Data: `YYYY-MM-DDTHH:mm` (campo `datetime-local`), lida em UTC−03:00, existente no calendário e maior que agora.
- `createEvent`, `updateEvent`, `publishEvent`: editar e publicar abrem transação, travam e verificam posse e estado. Cancelado rejeita os dois. Publicar o já publicado não muda nada. Evento publicado continua editável.
- `listOnSale(db)` e `getOnSale(db, eventId)`: publicados e não cancelados, por data.
- `findOwnedEvent(db, organizerId, eventId)`: null para inexistente ou de outro organizador, sem distinguir.
- `src/format.ts`: `formatMoney(cents)` → `R$ 1.234,56` com espaço comum (não NBSP); `formatDateTime(date)` → `05/12/2026 21:00`; `toIsoBrasilia(date)` → `2026-12-05T21:00:00-03:00`.

## Rotas
| Rota | Comportamento |
|---|---|
| `GET /organizador` | Lista só os próprios eventos, com estado e link |
| `GET /organizador/eventos/novo`, `POST /organizador/eventos` | Criação; sucesso → 303 para a gestão; inválido → 422 com mensagens e os valores digitados |
| `GET /organizador/eventos/:id` | Página de gestão |
| `POST /organizador/eventos/:id/editar` | Sucesso → 303; inválido → 422; cancelado → 409 |
| `POST /organizador/eventos/:id/publicar` | 303; cancelado → 409 |
| `GET /` | Vitrine: nome, data, local, preço e link para `/eventos/:id` |
| `GET /eventos/:id` | Página pública do evento à venda; senão 404 |

Campos do formulário: `name`, `startsAt`, `venue`, `capacity`, `price`. Sem `min`, `pattern` nem `required` no HTML: quem responde é o servidor. Página de evento de outro organizador ou inexistente: 404, sem nenhum dado.

Em evento cancelado, a gestão mostra os dados só para leitura, sem formulário. F02 não oferece a ação de cancelar (F07); só respeita `cancelled_at`.

## Provê
Tudo do módulo acima. A página de gestão é montada em seções, para que F06 (painel e check-in) e F07 (cancelar) acrescentem as suas. A página pública do evento reserva o lugar da compra (F04).

## Consome
F01: `request.user`, `requireRole('organizer')`, `withTransaction`, `renderPage`, `html`, `newId`, `isId`, helpers de teste.
