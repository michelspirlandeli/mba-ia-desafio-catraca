# F04. Compra na vitrine e Meus ingressos: spec

Critérios: F04-AC1 a AC4, X-01-04, X-02-04 e X-03-04 no [PRD](../../PRD.md).

## Módulo `src/storefront/`

| Rota | Comportamento |
|---|---|
| `GET /eventos/:id` | No lugar reservado por F02: formulário com `cardNumber` para participante com vaga; convite a entrar para visitante; aviso para organizador; `Ingressos esgotados` no lugar de tudo isso quando não há vaga |
| `POST /eventos/:id/comprar` | `requireRole('participant')`. Sucesso → 303 para `/meus-ingressos`; esgotado → 409 com `Ingressos esgotados`; cartão inválido → 422 com mensagem; fora de venda → 404 |
| `GET /meus-ingressos` | `requireRole('participant')`. Evento, data, status (rótulo) e código de cada ingresso, mais recentes primeiro |

- A compra usa só `purchaseTicket` com canal `web`, `buyerUserId` e e-mail da sessão. Nenhum SQL de vaga aqui.
- O campo de cartão não tem `pattern`, `maxlength` nem `required`; espaços nas pontas são aparados. O número nunca volta para a tela.
- `Ingressos esgotados` só aparece quando não há vaga. Se a recusa libera vaga, a página volta a vender.
- Evento cancelado ou estornado continua em "Meus ingressos", com o status atual.
- Link para "Meus ingressos" na navegação do participante.

## Provê
Canal `web` e "Meus ingressos", que F07 verifica após o cancelamento.

## Consome
F01: `requireRole`, `request.user`. F02: `getOnSale`, página pública. F03: `purchaseTicket`, vagas, `listTicketsByUser`, `statusLabel`.
