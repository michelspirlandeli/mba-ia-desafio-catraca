# F07: contrato

**Pré-requisitos:** projeto `catraca-eval-f07`, porta `3207`, `npm run up` com o gateway no tempo **padrão**. Tudo pela interface e pela API, como no fluxo do avaliador; banco só para conferir.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | Evento de lotação 5 com ingressos: web confirmado, API confirmado com check-in, lento aprovado (0003), lento recusado (0004) e recusado (0002). Cancelar pela gestão antes dos 30 s | 303; gestão mostra o evento cancelado |
| C02 | Consultar os cinco ingressos pela API em até 10 s | `refunded`, `refunded`, `cancelled`, `cancelled`, `declined` |
| C03 | Esperar 45 s desde as compras lentas e consultar de novo | Nada mudou |
| C04 | Vitrine, `/eventos/:id` e `POST` de compra web | Fora da vitrine; 404; 404; nenhum ingresso novo |
| C05 | "Meus ingressos" do comprador web | `estornado`, ainda com evento e código |
| C06 | Listagem e compra pela API | Fora da lista; 404 `event_not_available` |
| C07 | Check-in do código confirmado, do já utilizado e do recusado, ou a mensagem no lugar do campo | `Evento cancelado` |
| C08 | Painel | Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00, Estornados 2 |
| C09 | HTML da gestão; `POST` direto de editar e publicar | Sem as três ações; 409 e dados intactos |
| C10 | Cancelar de novo | Sem erro 500 e sem mudança em `cancelled_at` nem nos ingressos |
| C11 | Cancelar um rascunho | 409; segue rascunho. A gestão do rascunho não mostra o botão |
| C12 | B, participante e visitante: `POST` de cancelar em evento publicado de A | 404, 403, 303; evento segue à venda |
| C13 | Em 5 eventos novos, disparar 30 compras pela API e cancelar no meio da rajada; esperar 10 s | Nenhum ingresso `pending` nem `confirmed`; respostas só 202, 404 ou 409 |
| C14 | `npm run gates` | Sai com 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| F07-AC1 | C01, C10, C11, C14 |
| F07-AC2 | C02 |
| F07-AC3 | C09 |
| F07-AC4 | C13 |
| X-01-07 | C12 |
| X-02-07 | C04, C09 |
| X-03-07 | C03 |
| X-04-07 | C04, C05 |
| X-05-07 | C02, C06 |
| X-06-07 | C07, C08 |
