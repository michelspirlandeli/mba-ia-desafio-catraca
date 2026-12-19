# F04: contrato

**Pré-requisitos:** projeto `catraca-eval-f04`, porta `3204`, `npm run up` com o gateway no tempo **padrão**. Eventos criados pela interface como organizador A.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | Cadastrar participante novo, comprar com final 0001 e abrir `/meus-ingressos` | 303; ingresso com evento, código e `pendente`; em até 5 s, `confirmado` |
| C02 | Comparar o código da tela com o do banco | Igual |
| C03 | Evento de lotação 1 com compra pendente lenta; abrir a página como outro participante, visitante e dar `POST` direto | `Ingressos esgotados` nas páginas, sem formulário; `POST` 409 com a mesma mensagem; nenhum ingresso novo |
| C04 | Evento com vaga | `Ingressos esgotados` não aparece em lugar nenhum da página |
| C05 | Visitante: página e `POST`; organizador: página e `POST` | Convite a entrar e 303 para `/entrar`; sem formulário e 403 |
| C06 | Cartões `123`, vazio, 17 dígitos, letras, campo ausente | 422 com mensagem; nenhum ingresso; sem 500; número não ecoado |
| C07 | `/meus-ingressos` com outra conta, como visitante e como organizador | Sem o ingresso de C01; 303; 403 |
| C08 | Rascunho: `GET /eventos/:id` e `POST`; publicar e repetir | 404 e 404 sem ingresso; depois aparece na vitrine e vende |
| C09 | Final 0002 em evento de lotação 1 | `recusado` em até 5 s, e a página do evento volta a vender |
| C10 | 10 participantes comprando ao mesmo tempo em lotação 3 | 3 redirecionamentos e 7 respostas 409; 3 ingressos |
| C11 | `npm run gates` | Sai com 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| F04-AC1 | C01, C02, C11 |
| F04-AC2 | C03, C04, C10 |
| F04-AC3 | C05, C07 |
| F04-AC4 | C06 |
| X-01-04 | C01, C07 |
| X-02-04 | C08 |
| X-03-04 | C01, C09 |
