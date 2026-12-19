# F07: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F07. Cancelamento de evento |
| Data e hora | 2026-12-19 15:43:50 -0300 |
| Commit avaliado | `8a3ee3060b8696bbe9f40db20ff5f5471333db0e` |
| Branch | `feat/f07-cancelamento` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. `CATRACA_PROJECT=catraca-eval-f07`, `CATRACA_PORT=3207` |
| Host | Windows 11, Git Bash, Node v20.20.1, Docker 29.7.2 |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE=1`, lido no contêiner) |

A árvore estava limpa antes e depois dos testes (`git status --short` sem saída).

## Veredito: APROVADA

Os 14 itens do contrato passaram. Nenhuma tentativa extra violou F07-AC1 a AC4 nem X-01-07 a X-06-07. Há uma observação não bloqueante, no fim.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | 303, 5,6 s após as compras lentas; gestão com Estado `Cancelado` |
| C02 | Passou | Em 11 ms: `refunded`, `refunded` (com `checkedIn`), `cancelled`, `cancelled`, `declined` |
| C03 | Passou | 47,0 s após as compras lentas, nada mudou; as duas respostas tardias foram processadas |
| C04 | Passou | Fora da vitrine; página 404; compra 404; ingressos 5 → 5 |
| C05 | Passou | `Estornado`, com nome, data e código |
| C06 | Passou | Fora da lista; compra 404 `event_not_available` |
| C07 | Passou | `Evento cancelado` para os códigos que eram confirmado, já utilizado, recusado e pendente |
| C08 | Passou | 0, 0, 0, 0, R$ 0,00 e Estornados 2 |
| C09 | Passou | HTML só com o check-in; editar e publicar respondem 409, com a linha do evento intacta |
| C10 | Passou | 3 repetições em sequência e 10 simultâneas: 303, sem mudança no evento nem nos ingressos |
| C11 | Passou | 409; segue rascunho; gestão sem o botão |
| C12 | Passou | B 404, participante 403, visitante 303 para `/entrar`; evento à venda e ingressos iguais |
| C13 | Passou | 15 rodadas de 30 compras em eventos novos: só 202, 404 e 409; nenhum `pending` nem `confirmed` |
| C14 | Passou | Saída 0: tipos, lint e 137 testes |

## Evidências

### Método
Scripts Node no host usaram só HTTP: formulários da interface com cookie de sessão e API de parceiros com a chave padrão. Os cartões são `411122223333` seguido do final indicado. O banco só foi lido, por `psql`, para conferência. A única compra fora de HTTP é a de X3, feita pela CLI do projeto.

As linhas `OK`/`FALHA` são comparações dos scripts. As mensagens entre aspas saem do elemento `role="status"` ou `role="alert"` da página, e o painel, dos pares `<dt>`/`<dd>`. Os blocos são a saída dos scripts, separada por item (`...` marca os trechos de outros itens); a seção C03 vem no fim porque a espera foi ocupada pelos outros itens. O `sha256` dos quatro arquivos principais (cancelamento, rotas, gestão e laço do gateway) no contêiner é igual ao do checkout.

### Ambiente
`CATRACA_PROJECT=catraca-eval-f07 CATRACA_PORT=3207 npm run up` saiu com 0 na primeira tentativa. Nenhuma chamada ao Docker precisou ser repetida nesta avaliação.

```text
 Container catraca-eval-f07-db-1 Healthy
 Container catraca-eval-f07-app-1 Healthy

Catraca no ar: http://localhost:3207
```

### C01 a C12

Colunas de ingressos: código, canal, final do id, status, tem check-in, preço. Colunas do evento: nome, início, local, lotação, preço, publicação, cancelamento.

```text
== C01
evento evt_w9fkb5rgbn8vu31c
compra web 0001 -> HTTP 303 /meus-ingressos
compra API 0001 -> HTTP 202 {"ticketId":"tkt_kl0inr1aafdyd444","code":"9K2URRGX","status":"pending"}
compra API 0003 -> HTTP 202 {"ticketId":"tkt_64lttj12ns7d86tk","code":"RYJ2TS4D","status":"pending"}
compra API 0004 -> HTTP 202 {"ticketId":"tkt_qqt4bl7lc8dg140x","code":"W7EB9Q9V","status":"pending"}
compra API 0002 -> HTTP 202 {"ticketId":"tkt_8le3f2dpdmmvmfmk","code":"NQ36MUVM","status":"pending"}
check-in do confirmado da API -> 200 Entrada liberada
antes: web=confirmed api=confirmed(checkedIn) lentoAprov=pending lentoRec=pending rec=declined
painel antes: Publicado | Confirmados=2 | Pendentes=2 | Check-ins=1 | Vagas disponíveis=1 | Receita=R$ 200,00 | Estornados=0
formulários antes: …/check-in …/editar …/cancelar | botão: true | irreversível: true
OK    cenário montado
OK    C01 cancelar 303 antes dos 30 s: HTTP 303 -> /organizador/eventos/evt_w9fkb5rgbn8vu31c, 5.6 s após as compras lentas
== C02
OK    C02 11 ms após o cancelamento: web=refunded api=refunded(checkedIn) lentoAprov=cancelled lentoRec=cancelled rec=declined
OK    C01 gestão cancelada: Estado=Cancelado
Show F07 | 2027-06-01 23:00:00+00 | Bar | 5 | 10000 | 2026-12-19 18:39:56.924634+00 | 2026-12-19 18:40:02.669922+00
JPWNFW9B | web | ho3s | refunded | f | 10000
9K2URRGX | partner | d444 | refunded | t | 10000
RYJ2TS4D | partner | 86tk | cancelled | f | 10000
W7EB9Q9V | partner | 140x | cancelled | f | 10000
NQ36MUVM | partner | mfmk | declined | f | 10000
== C04
OK    C04 fora da vitrine (vizinho presente)
OK    C04 GET página visitante: HTTP 404
OK    C04 GET página participante: HTTP 404
OK    C04 GET página organizador A: HTTP 404
OK    C04 POST compra web: HTTP 404; ingressos 5 -> 5
== C05
OK    C05: Show F07 Data 01/06/2027 20:00 Status Estornado Código JPWNFW9B
== C06
OK    C06 fora da listagem (vizinho presente): ["Vizinho F07"]
OK    C06 compra: HTTP 404 {"error":"event_not_available"}
== C07
OK    C07 era confirmado: HTTP 200 "Evento cancelado"
OK    C07 era já utilizado: HTTP 200 "Evento cancelado"
OK    C07 era recusado: HTTP 200 "Evento cancelado"
OK    C07 era pendente: HTTP 200 "Evento cancelado"
extra: código inexistente -> Ingresso inválido para este evento
extra: minúsculas com espaços -> Evento cancelado
extra: código do cancelado em outro evento -> Ingresso inválido para este evento
== C08
OK    C08: Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=2
== C09
OK    C09 HTML sem as ações: formulários: …/check-in
OK    C09 POST editar válido: HTTP 409 "Este evento foi cancelado e não pode mais ser alterado."; linha do evento igual: true
OK    C09 POST editar inválido: HTTP 409 "Este evento foi cancelado e não pode mais ser alterado."; linha do evento igual: true
OK    C09 POST publicar: HTTP 409 "Este evento foi cancelado e não pode mais ser alterado."; linha do evento igual: true
== C10
OK    C10 repetição 1: HTTP 303; evento igual: true; ingressos iguais: true
OK    C10 repetição 2: HTTP 303; evento igual: true; ingressos iguais: true
OK    C10 repetição 3: HTTP 303; evento igual: true; ingressos iguais: true
OK    C10 10 repetições simultâneas: {"303":10}
== C11
OK    C11 gestão sem botão: formulários: …/publicar …/editar
OK    C11 POST: HTTP 409 "Só um evento publicado pode ser cancelado."; Estado=Rascunho; Rascunho F07 | 2027-06-01 23:00:00+00 | Bar | 5 | 10000 |  |
extra: rascunho ainda pode ser publicado -> 303
== C12
5X3QFG49 | partner | jvxx | confirmed | f | 10000
RBQV4HPD | partner | nhf4 | pending | f | 10000
OK    C12 B: HTTP 404; evento e ingressos iguais: true
OK    C12 participante: HTTP 403; evento e ingressos iguais: true
OK    C12 visitante: HTTP 303 -> /entrar; evento e ingressos iguais: true
extra: B em evento já cancelado de A -> 404 sem dados
extra: B em evento de A recém-publicado -> 404
OK    C12 segue à venda
== extra: rotas e ids
GET cancelar -> 404
id inexistente -> 404
id malformado -> 404
== C03
OK    C03 47.0 s após as compras lentas: web=refunded api=refunded(checkedIn) lentoAprov=cancelled lentoRec=cancelled rec=declined
respostas do gateway (final do id, aprovada, vencida e liquidada depois do cancelamento):
ho3s | t | f | t | 2.6
d444 | t | f | t | 3.1
86tk | t | t | t | 34.4
140x | f | t | t | 37.1
mfmk | f | f | t | 4.0
OK    C03 painel: Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=2
vizinho, não cancelado, após as respostas: confirmed=2
FALHAS: 0
```

Em C03, as linhas `86tk` (final 0003, aprovada) e `140x` (final 0004, recusada) são respostas que venceram depois do cancelamento e foram liquidadas, sem alterar o ingresso.

### C13

Primeira série: as 30 compras saem juntas e o cancelamento é disparado depois de algumas respostas.

```text
== C13: 30 compras pela API, cancelamento no meio da rajada (cartões 0001 a 0004 misturados)
OK    C13 rodada 1, lotação 100, cancelar após 3 respostas: cancelar 303; respostas {"202 pending":30}
      logo depois: cancelled=30
OK    C13 rodada 2, lotação 100, cancelar após 10 respostas: cancelar 303; respostas {"202 pending":30}
      logo depois: cancelled=30
OK    C13 rodada 3, lotação 100, cancelar após 20 respostas: cancelar 303; respostas {"202 pending":30}
      logo depois: cancelled=30
OK    C13 rodada 4, lotação 10, cancelar após 12 respostas: cancelar 303; respostas {"202 pending":10,"409 sold_out":20}
      logo depois: cancelled=10
OK    C13 rodada 5, lotação 10, cancelar após 5 respostas: cancelar 303; respostas {"202 pending":10,"409 sold_out":20}
      logo depois: cancelled=10
...
== C13: ao menos 10 s depois
OK    C13 evt_18mh372it6ebhqwe: vendidos 30 (lotação 100); cancelled=30
OK    C13 evt_4ycquex1u45crqmk: vendidos 30 (lotação 100); cancelled=30
OK    C13 evt_ebldkvo7o71b5oiv: vendidos 30 (lotação 100); cancelled=30
OK    C13 evt_coimt5uc3w6dw0rj: vendidos 10 (lotação 10); cancelled=10
OK    C13 evt_ufzu1up8iv2768dr: vendidos 10 (lotação 10); cancelled=10
...
C13 de novo, com todas as respostas lentas vencidas:
OK    evt_18mh372it6ebhqwe: cancelled=30
OK    evt_4ycquex1u45crqmk: cancelled=30
OK    evt_ebldkvo7o71b5oiv: cancelled=30
OK    evt_coimt5uc3w6dw0rj: cancelled=10
OK    evt_ufzu1up8iv2768dr: cancelled=10
eventos cancelados com ingresso pendente ou confirmado no banco: 0
FALHAS: 0
```

Nessa série nenhuma compra recebeu 404: todas já estavam na fila quando o cancelamento chegou. Para o cancelamento cair de fato no meio, repeti 10 rodadas com o disparo em grupos de 5 a cada 4 ms. Em 9 delas houve recusas 404 depois das vendas.

```text
== C13 (disparo em grupos de 5 a cada 4 ms; cancelar junto com o 15º disparo)
OK    rodada 1, lotação 100: cancelar 303; {"202 pending":30}; logo depois: cancelled=30
OK    rodada 2, lotação 10: cancelar 303; {"202 pending":10,"409 sold_out":5,"404 event_not_available":15}; logo depois: cancelled=10
OK    rodada 3, lotação 100: cancelar 303; {"202 pending":15,"404 event_not_available":15}; logo depois: cancelled=15
OK    rodada 4, lotação 10: cancelar 303; {"202 pending":10,"409 sold_out":5,"404 event_not_available":15}; logo depois: cancelled=10
OK    rodada 5, lotação 100: cancelar 303; {"202 pending":15,"404 event_not_available":15}; logo depois: cancelled=15
OK    rodada 6, lotação 10: cancelar 303; {"202 pending":10,"409 sold_out":5,"404 event_not_available":15}; logo depois: cancelled=10
OK    rodada 7, lotação 100: cancelar 303; {"202 pending":15,"404 event_not_available":15}; logo depois: cancelled=15
OK    rodada 8, lotação 10: cancelar 303; {"202 pending":10,"409 sold_out":5,"404 event_not_available":15}; logo depois: cancelled=10
OK    rodada 9, lotação 100: cancelar 303; {"202 pending":15,"404 event_not_available":15}; logo depois: cancelled=15
OK    rodada 10, lotação 10: cancelar 303; {"202 pending":10,"409 sold_out":5,"404 event_not_available":15}; logo depois: cancelled=10
OK    houve recusa 404 no meio da rajada: 135
== C13: ao menos 10 s depois
OK    evt_hhsz32qvzzbe47ox: 202: 30; cancelled=30
OK    evt_cvyaaf73naut4jos: 202: 10; cancelled=10
OK    evt_tm79dgx5q71ew8nu: 202: 15; cancelled=15
OK    evt_puucw7f00jliwngx: 202: 10; cancelled=10
OK    evt_s489lhvwrsg8yw2l: 202: 15; cancelled=15
OK    evt_l3tl438r60xcj1or: 202: 10; cancelled=10
OK    evt_wxhyqvvopoabdqks: 202: 15; cancelled=15
OK    evt_r2ik21fzmpl1jin6: 202: 10; cancelled=10
OK    evt_k9nwc4vy1cwmysjc: 202: 15; cancelled=15
OK    evt_w7p7v1a12f79stbu: 202: 10; cancelled=10
FALHAS: 0
```

### C14
Executado com `CATRACA_PROJECT=catraca-eval-f07 npm run gates`, depois do `reset`. Saída 0, em 18,9 s. Final da saída:

```text
ℹ tests 137
ℹ suites 0
ℹ pass 137
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 11734.028602
===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes
Gates: passaram.
```

## Tentativas extras

Além das linhas `extra:` do primeiro bloco (código de outro evento, código inexistente, ids inválidos, `GET` na rota de cancelar).

**X1. Cancelar durante as respostas do gateway, com 30 check-ins simultâneos, em 4 eventos.** Nenhum pendente nem confirmado restou. Toda entrada liberada ficou em ingresso estornado.

```text
== X1: cancelar durante as respostas do gateway e check-ins
OK    X1 evt_g8x2qfspuwj6bxvb: cancelar 303; check-ins {"200 Ingresso não confirmado":24,"200 Entrada liberada":6}; cancelled=20 declined=4 refunded=6
      ingressos com entrada registrada: refunded 6
OK    X1 evt_zuxxjqsx45lnj9fn: cancelar 303; check-ins {"200 Entrada liberada":7,"200 Ingresso não confirmado":23}; cancelled=20 declined=3 refunded=7
      ingressos com entrada registrada: refunded 7
OK    X1 evt_btdzvsph9udj8tx9: cancelar 303; check-ins {"200 Ingresso não confirmado":21,"200 Entrada liberada":9}; cancelled=16 declined=5 refunded=9
      ingressos com entrada registrada: refunded 9
OK    X1 evt_lfk97d358ffsvxhi: cancelar 303; check-ins {"200 Entrada liberada":11,"200 Ingresso não confirmado":19}; cancelled=12 declined=7 refunded=11
      ingressos com entrada registrada: refunded 11
```

**X2. Cancelar em paralelo com editar, publicar, cancelar, cancelar por B e 10 compras.** Sem erro 500.

```text
== X2: cancelar em paralelo com editar, publicar, cancelar de novo e cancelar por B
OK    X2 rodada 1: editar,cancelar,publicar,cancelar,cancelar B,editar,cancelar = 409,303,303,303,404,409,303; compras {"202":10}; cancelled=10
OK    X2 rodada 2: editar,cancelar,publicar,cancelar,cancelar B,editar,cancelar = 409,303,303,303,404,409,303; compras {"202":10}; cancelled=10
OK    X2 rodada 3: editar,cancelar,publicar,cancelar,cancelar B,editar,cancelar = 409,303,409,303,404,409,303; compras {"202":10}; cancelled=10
OK    X2 rodada 4: editar,cancelar,publicar,cancelar,cancelar B,editar,cancelar = 409,303,409,303,404,409,303; compras {"202":10}; cancelled=10
OK    X2 rodada 5: editar,cancelar,publicar,cancelar,cancelar B,editar,cancelar = 409,303,303,303,404,409,303; compras {"202":9,"404":1}; cancelled=9
```

**X3. Compras por outro processo durante o cancelamento.**

```text
== X3: compras por outro processo (CLI) durante o cancelamento
Uso: /   node src/cli/tickets.ts buy <eventId> <cartão> [--user <email>] /   node src/cli/tickets.ts show <ticketId> /   node src/cli/tickets.ts burst <eventId> <cartão> <n>
  "ok": false,
  "reason": "event_not_available"
}
OK    X3: cancelar 303; cancelled=4
```

**X4. Leituras da gestão durante o cancelamento, em 12 eventos de lotação 40 com 10 ingressos pendentes.** O título impresso cita a API, mas só a gestão foi lida. Ver a observação O1.

```text
== X4: leituras durante o cancelamento (gestão e API), procurando estado misto
leituras 1849
  945x Publicado: Confirmados=0 | Pendentes=10 | Check-ins=0 | Vagas disponíveis=30 | Receita=R$ 0,00 | Estornados=0
  891x Cancelado: Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=0
  13x Publicado: Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=40 | Receita=R$ 0,00 | Estornados=0
```

**X5. `docker kill` na aplicação logo após o cancelamento, com respostas na fila, e nova partida.**

```text
== X5: queda da aplicação (SIGKILL) logo após o cancelamento, com respostas lentas na fila
aplicação de volta: true em 6.4 s; cancelar 303
Meus ingressos: Queda Data 01/06/2027 20:00 Status Recusado Código XSYTVE23 // Queda Data 01/06/2027 20:00 Status Cancelado Código DRYY6K86
OK    X5 após 46.0 s: cancelled=3 declined=1; fila liquidada: 4/4
```

**X6. 30 check-ins espaçados em torno do cancelamento, em 4 eventos com 30 confirmados.** Nenhuma entrada posterior ao cancelamento.

```text
== X6: check-ins espaçados em torno do cancelamento
antes: confirmed=30
OK    X6: {"200 Entrada liberada":10,"200 Evento cancelado":20}; refunded=30; entradas gravadas 10, posteriores ao cancelamento 0; Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=30
antes: confirmed=30
OK    X6: {"200 Entrada liberada":10,"200 Evento cancelado":20}; refunded=30; entradas gravadas 10, posteriores ao cancelamento 0; Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=30
antes: confirmed=30
OK    X6: {"200 Entrada liberada":10,"200 Evento cancelado":20}; refunded=30; entradas gravadas 10, posteriores ao cancelamento 0; Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=30
antes: confirmed=30
OK    X6: {"200 Entrada liberada":10,"200 Evento cancelado":20}; refunded=30; entradas gravadas 10, posteriores ao cancelamento 0; Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 0,00 | Estornados=30
```

## Defeitos

Nenhum defeito que viole critério do PRD.

### Observação não bloqueante

**O1. Leitura da gestão concorrente ao cancelamento pode misturar dois instantes.** Em 13 de 1849 leituras de X4, a página mostrou `Publicado` com Pendentes 0 e Vagas disponíveis 40, combinação que o evento nunca teve: antes eram 10 pendentes e 30 vagas; depois, `Cancelado` e 0 vagas.

- Causa, pela leitura do código: `renderManagement` recebe o evento lido em uma consulta e `getDashboard` conta os ingressos em outra; o cancelamento pode ser gravado entre as duas. `listOnSaleWithSeats` também lê em duas consultas, mas o efeito não foi testado ali.
- Por que não reprova: só ocorre em requisição cuja leitura do evento é anterior ao cancelamento. Os critérios tratam do estado depois dele, e recarregar a página mostra os valores corretos. Nada é gravado errado.
- Para reproduzir: criar e publicar evento de lotação 40, fazer 10 compras, manter 8 leitores em laço em `GET /organizador/eventos/:id` e cancelar.

## Encerramento
`npm run reset` removeu os contêineres, a rede e o volume de `catraca-eval-f07`; `docker ps -a --filter name=catraca-eval-f07` não lista nada.
