# F05: contrato

**Pré-requisitos:** projeto `catraca-eval-f05`, porta `3205`, `npm run up` com o gateway no tempo **padrão**. `$API=http://localhost:3205`, `$KEY=catraca-parceiro-dev-key`. Eventos criados pela interface como organizador A. Verificação com `curl`.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | Três rotas sem cabeçalho e com chave errada; `POST` também com corpo inválido e evento inexistente | 401 e corpo `{"error":"unauthorized"}` em todas |
| C02 | Listagem com a chave padrão, logo após `npm run up`, sem configurar nada | 200 com array JSON |
| C03 | Criar evento em rascunho, listar, comprar; publicar e listar | Fora da lista e 404 `event_not_available`; depois na lista com `name`, `startsAt` em ISO com `-03:00`, `priceCents` e `availableSeats` do cadastro, e só esses cinco campos |
| C04 | Compra com final 0001 | 202 na hora, só `ticketId`, `code` e `status: "pending"` |
| C05 | Consultar o ingresso logo depois e após 5 s | 200 com os cinco campos, `pending` e depois `confirmed`; `checkedIn: false` |
| C06 | Consultar ingresso vendido pelo canal web (CLI com `--user`) | 200 com os mesmos campos |
| C07 | Corpos inválidos: vazio, JSON quebrado, sem `buyerEmail`, sem `cardNumber`, e-mail `abc`, cartão `123`, cartão numérico, `null`, `[]`, sem `Content-Type` | 422 `invalid_request` em todos |
| C08 | Corpo inválido em evento inexistente; corpo válido em inexistente, em id malformado e em evento com `cancelled_at` | 422; 404 `event_not_available` nos demais |
| C09 | Evento esgotado: corpo válido e corpo inválido | 409 `sold_out`; 422 |
| C10 | Ingresso inexistente e id malformado | 404 `ticket_not_found` |
| C11 | Compra com final 0004 em lotação 2: ver `availableSeats` antes, durante e 45 s depois | 2, 1, 2, com o ingresso `declined` |
| C12 | Rajada do passo 15 do fluxo (30 com `xargs -P 30`), em 5 eventos novos de lotação 5 | Sempre 5 respostas 202 e 25 respostas 409 |
| C13 | `npm run gates` | Sai com 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| F05-AC1 | C01 |
| F05-AC2 | C02, C03 |
| F05-AC3 | C04, C13 |
| F05-AC4 | C07, C08, C09 |
| F05-AC5 | C05, C06, C10 |
| X-01-05 | C01, C02 |
| X-02-05 | C03 |
| X-03-05 | C11, C12 |
