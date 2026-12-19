# F06: contrato

**Pré-requisitos:** projeto `catraca-eval-f06`, porta `3206`, `npm run up` com o gateway no tempo **padrão**. Eventos criados pela interface. Compras pela CLI (`src/cli/tickets.ts`), dos dois canais.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | Painel de rascunho e de publicado sem vendas, lotação 5 | 0, 0, 0, 5, R$ 0,00, 0 |
| C02 | Duas compras a R$ 100,00 (uma de cada canal), editar para R$ 150,00, outra compra; esperar | Confirmados 3, Receita R$ 350,00, Vagas 2 |
| C03 | Acrescentar uma compra lenta (0004) e uma recusada (0002) e ler antes dos 30 s e após 45 s | Pendentes 1 e Vagas 1; depois Pendentes 0 e Vagas 2; receita igual |
| C04 | Check-in de código confirmado; de novo | `Entrada liberada` e Check-ins 1 na mesma resposta; `Ingresso já utilizado`, ainda 1 |
| C05 | Check-in de código recusado e de pendente | `Ingresso não confirmado` nos dois |
| C06 | `ZZZZZZZZ`, vazio, muito longo, com `%00`, campo ausente | `Ingresso inválido para este evento`; nenhum 500 |
| C07 | Código confirmado de evento de B no check-in do evento de A | `Ingresso inválido para este evento`; o ingresso de B continua sem check-in |
| C08 | Marcar o evento como cancelado no banco; check-in de código do evento e de código de outro | `Evento cancelado`; `Ingresso inválido para este evento` |
| C09 | 10 check-ins simultâneos do mesmo código | Um `Entrada liberada` e nove `Ingresso já utilizado` |
| C10 | Código em minúsculas e com espaços nas pontas | Tratado como o mesmo código |
| C11 | B, participante e visitante: `GET` da gestão e `POST` de check-in com código válido | 404, 403, 303; sem dados; ingresso intacto |
| C12 | `GET` da gestão sem ter feito check-in | Nenhuma das cinco mensagens aparece no HTML (em evento não cancelado) |
| C13 | `npm run gates` | Sai com 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| F06-AC1 | C04, C05, C06, C08, C10, C12, C13 |
| F06-AC2 | C09 |
| F06-AC3 | C01, C02, C03, C04 |
| F06-AC4 | C02 |
| X-01-06 | C11 |
| X-02-06 | C04, C07 |
| X-03-06 | C02, C03 |
