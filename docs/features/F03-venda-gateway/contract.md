# F03: contrato

**Pré-requisitos:** projeto `catraca-eval-f03`, porta `3203`, `npm run up` com o gateway no tempo **padrão**. Eventos criados pela interface. CLI: `docker compose -p catraca-eval-f03 exec -T app node src/cli/tickets.ts ...`.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | `buy` com final 0001, medindo o tempo; `show` logo depois | Retorna na hora, `pending`, com código de 8 caracteres e o preço do evento; um ingresso no banco |
| C02 | `buy` em evento de lotação 2 até encher, com pendentes lentos (0003) | Duas vendas e depois `sold_out`; exatamente 2 linhas |
| C03 | `burst` de 30 em lotação 5, em 5 eventos novos | Sempre 5 vendas e 25 `sold_out`; 5 linhas por evento |
| C04 | Dois `burst` de 30 ao mesmo tempo, em **processos** diferentes, no mesmo evento novo de lotação 5; 3 rodadas | 5 vendas no total em cada rodada |
| C05 | `buy` com 0001, 0002 e 9999, lendo `show` a cada segundo | Muda entre 2 e 5 s: `confirmed`, `declined`, `declined` |
| C06 | `buy` com 0003 e 0004 | `pending` até os 30 s; depois, até os 40 s, `confirmed` e `declined` |
| C07 | Encher o evento com um 0002 e comprar de novo após a recusa | Vaga volta e a compra é aceita |
| C08 | `buy` com 15 dígitos, 17 dígitos, letras e vazio | `invalid_card`; nenhuma linha criada |
| C09 | Compra lenta; marcar o ingresso como `cancelled` no banco; esperar a resposta | Continua `cancelled` |
| C10 | Compra lenta; reiniciar o contêiner `app` antes dos 30 s | O ingresso é confirmado depois do reinício |
| C11 | `buy --user participante@catraca.test` e `buy` sem usuário | Ligado ao usuário da seed com canal `web`; sem usuário com canal `partner` |
| C12 | `buy` em rascunho, inexistente, com `cancelled_at` marcado e publicado | `event_not_available` nos três primeiros; aceito no último |
| C13 | Com 2 vagas ocupadas, editar a lotação para 1, depois 2, depois 3 | 422 e dados intactos; aceito; aceito, com 1 vaga na vitrine |
| C14 | Comprar a R$ 100,00, editar para R$ 150,00, comprar de novo | Valores gravados 10000 e 15000 |
| C15 | Procurar o número do cartão no banco e nos logs | Não aparece |
| C16 | `npm run gates` | Sai com 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| F03-AC1 | C01, C16 |
| F03-AC2 | C02, C07 |
| F03-AC3 | C03, C04 |
| F03-AC4 | C05, C06, C07 |
| F03-AC5 | C08, C15 |
| F03-AC6 | C09, C10 |
| X-01-03 | C11 |
| X-02-03a | C12 |
| X-02-03b | C13 |
| X-02-03c | C14 |
