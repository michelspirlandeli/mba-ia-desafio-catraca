# F06: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F06. Operação do evento: check-in e painel |
| Data e hora | 2026-12-19 15:15:09 -0300 |
| Commit avaliado | `134a52a41b2000ea6e68485bd025cbf9ec01608f` |
| Branch | `feat/f06-checkin-painel` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. Execução na worktree `.worktrees/f06`, com `CATRACA_PROJECT=catraca-eval-f06` e `CATRACA_PORT=3206` |
| Host | Windows 11, Git Bash, Node v20.20.1, Docker 29.7.2, compartilhado com outros agentes |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE=1`, lido no contêiner) |

A árvore estava limpa antes e depois dos testes (`git status --short` sem saída).

## Veredito: APROVADA

Os 13 itens do contrato passaram. Nenhuma tentativa extra violou critério de F06-AC1 a AC4, X-01-06, X-02-06 nem X-03-06. Há duas observações não bloqueantes, no fim.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | Rascunho e publicado: 0, 0, 0, 5, R$ 0,00, 0 |
| C02 | Passou | Confirmados 3, Receita R$ 350,00, Vagas 2 |
| C03 | Passou | Aos 8,1 s: Pendentes 1, Vagas 1; aos 45,5 s: Pendentes 0, Vagas 2; receita R$ 350,00 nas duas leituras |
| C04 | Passou | `Entrada liberada` com Check-ins 1 na mesma resposta; depois `Ingresso já utilizado`, ainda 1 |
| C05 | Passou | Recusado e pendente: `Ingresso não confirmado` |
| C06 | Passou | 16 entradas, entre elas as cinco do contrato: todas `Ingresso inválido para este evento`, HTTP 200 |
| C07 | Passou | Mensagem de inválido; o ingresso de B segue confirmado e sem check-in |
| C08 | Passou | `Evento cancelado` para os quatro ingressos do evento; inválido para códigos de outros eventos |
| C09 | Passou | 6 rodadas de 10: sempre 1 liberada e 9 já utilizadas |
| C10 | Passou | Minúsculas com espaços e tabulação libera; o código original depois é já utilizado |
| C11 | Passou | B 404, participante 403, visitante 303 para `/entrar`, em GET e POST; sem dados; ingresso intacto |
| C12 | Passou | Nenhuma das cinco mensagens no GET de rascunho nem de publicado |
| C13 | Passou | Saída 0 na segunda tentativa: tipos, lint e 96 testes. A primeira parou na construção da imagem |

## Evidências

### Método
Scripts Node no host criaram, publicaram e editaram os eventos por requisições HTTP aos formulários da interface e compraram por `docker compose -p catraca-eval-f06 exec -T app node src/cli/tickets.ts buy …` (`web` com `--user participante@catraca.test`; `partner` sem usuário). Os cartões são `411122223333` seguido do final indicado. O banco foi lido por `psql` e alterado só para marcar o cancelamento (C08, X3) e os status `refunded` e `cancelled` (X1), que nesta branch não têm rota.

`mensagens=[…]` lista todas as ocorrências das cinco mensagens no HTML inteiro da resposta. Os números do painel vêm dos pares `<dt>`/`<dd data-metric>`. As linhas `OK`/`FALHA` são as comparações dos scripts, com igualdade exata. Só linhas em branco foram removidas. Os blocos estão na ordem de execução: C05 a C08, C10 e C11 rodaram durante a espera de C03.

O sha256 do conteúdo de `src/` e `migrations/` dentro do contêiner é igual ao do checkout (`bd003d7f…03780c`).

### Ambiente
`CATRACA_PROJECT=catraca-eval-f06 CATRACA_PORT=3206 npm run up`. Primeira tentativa, saída 1:

```text
> catraca@0.1.0 up
> node scripts/up.mjs
 Image catraca-eval-f06-app Building
failed to fetch metadata: exit status 2
A subida do projeto "catraca-eval-f06" falhou. Últimas linhas da aplicação:
real	0m3.572s
```

A segunda, segundos depois e sem mudança nenhuma, saiu com 0:

```text
 Container catraca-eval-f06-db-1 Healthy
 Container catraca-eval-f06-app-1 Healthy
Catraca no ar: http://localhost:3206
real	0m14.967s
user	0m0.090s
sys	0m0.293s
```

Nenhuma outra chamada ao Docker durante os itens precisou de repetição.

### C01

```text
  evento evt_ejonr74zk437kd50 "Show F06" lotação 5 R$ 100,00 rascunho
  rascunho : Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=5 | Receita=R$ 0,00 | Estornados=0
OK    C01 rascunho
OK    C12 GET rascunho sem mensagens
  publicado: Confirmados=0 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=5 | Receita=R$ 0,00 | Estornados=0
OK    C01 publicado
```

### C02

```text
  buy evt_ejonr74zk437kd50 final 0001 web -> K8EKMQAA pending web 10000
  buy evt_ejonr74zk437kd50 final 0001 partner -> Q3JDFT3U pending partner 10000
  editar para 150,00 -> HTTP 303
  buy evt_ejonr74zk437kd50 final 0001 web -> B2A65VSA pending web 15000
  painel: Confirmados=3 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=2 | Receita=R$ 350,00 | Estornados=0
OK    C02
```

### C12

```text
OK    C12 GET publicado: HTTP 200 mensagens=[]
```

### C03 (parte 1) e preparação de C07/C08

```text
  buy evt_ejonr74zk437kd50 final 0004 partner -> 53Y9F54E pending partner 15000
  buy evt_ejonr74zk437kd50 final 0002 web -> 4GN59NVN pending web 15000
  evento evt_2fiqolfzstewcouz "Evento de B" lotação 5 R$ 100,00 publicado
  buy evt_2fiqolfzstewcouz final 0001 partner -> NGU75R5N pending partner 10000
  evento evt_vzv95hbud07se24d "Evento a cancelar" lotação 6 R$ 100,00 publicado
  buy evt_vzv95hbud07se24d final 0001 web -> XEJQQW5B pending web 10000
  buy evt_vzv95hbud07se24d final 0001 partner -> DYE2E9YE pending partner 10000
  buy evt_vzv95hbud07se24d final 0002 partner -> 4NJM3NRQ pending partner 10000
  buy evt_vzv95hbud07se24d final 0004 partner -> 7VHQ8BXW pending partner 10000
  8.1 s após a compra lenta: Confirmados=3 | Pendentes=1 | Check-ins=0 | Vagas disponíveis=1 | Receita=R$ 350,00 | Estornados=0
OK    C03 antes dos 30 s
```

### C04

```text
OK    C04 1ª vez: HTTP 200 mensagens=["Entrada liberada"]
  painel na mesma resposta: Confirmados=3 | Pendentes=1 | Check-ins=1 | Vagas disponíveis=1 | Receita=R$ 350,00 | Estornados=0
OK    C04 Check-ins 1 na mesma resposta
OK    C04 2ª vez: HTTP 200 mensagens=["Ingresso já utilizado"]
  painel: Confirmados=3 | Pendentes=1 | Check-ins=1 | Vagas disponíveis=1 | Receita=R$ 350,00 | Estornados=0
OK    C04 ainda 1
```

### C05

```text
OK    C05 recusado 4GN59NVN: HTTP 200 mensagens=["Ingresso não confirmado"]
OK    C05 pendente 53Y9F54E (8.1 s): HTTP 200 mensagens=["Ingresso não confirmado"]
  banco: K8EKMQAA|confirmed|t ; Q3JDFT3U|confirmed|f ; B2A65VSA|confirmed|f ; 53Y9F54E|pending|f ; 4GN59NVN|declined|f
```

### C07

```text
OK    C07 código de B em evento de A: HTTP 200 mensagens=["Ingresso inválido para este evento"]
  ingresso de B (status, sem check-in): confirmed|t
OK    C07 ingresso de B intacto
  painel de B: Confirmados=1 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=4 | Receita=R$ 100,00 | Estornados=0
```

### C08

```text
OK    C08 (preparo) x2 entra antes do cancelamento: HTTP 200 mensagens=["Entrada liberada"]
OK    C08 código confirmado: HTTP 200 mensagens=["Evento cancelado"]
OK    C08 código já utilizado: HTTP 200 mensagens=["Evento cancelado"]
OK    C08 código recusado: HTTP 200 mensagens=["Evento cancelado"]
OK    C08 código pendente: HTTP 200 mensagens=["Evento cancelado"]
OK    C08 código de outro evento de A: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C08 código de evento de B: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C08 código inexistente: HTTP 200 mensagens=["Ingresso inválido para este evento"]
  check-ins no banco: 1
```

### C06

```text
OK    C06 ZZZZZZZZ: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 vazio: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 só espaços: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 muito longo (10.000): HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 muito longo (1.000.000): HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 %00: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 AB%00CD: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 campo ausente: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 outro campo: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 campo repetido: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 %FF: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 %ZZ: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 aspas SQL: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 curinga: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 emoji: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 HTML: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    C06 HTML não é refletido
OK    extra corpo sem corpo: HTTP 200 ["Ingresso inválido para este evento"]
OK    extra corpo JSON: HTTP 200 ["Ingresso inválido para este evento"]
OK    extra corpo JSON null: HTTP 200 ["Ingresso inválido para este evento"]
OK    extra corpo JSON quebrado: HTTP 400 []
OK    extra corpo text/plain: HTTP 200 ["Ingresso inválido para este evento"]
OK    extra corpo 2 MB: HTTP 413 []
```

### C10

```text
OK    C10 "  q3jdft3u<tab> ": HTTP 200 mensagens=["Entrada liberada"]
OK    C10 original: HTTP 200 mensagens=["Ingresso já utilizado"]
```

### C11 (código válido de t3, ainda sem check-in)

```text
OK    C11 B GET: HTTP 404 vazamento=[]
OK    C11 B POST: HTTP 404 vazamento=[]
OK    C11 participante GET: HTTP 403 vazamento=[]
OK    C11 participante POST: HTTP 403 vazamento=[]
OK    C11 visitante GET: HTTP 303 -> /entrar vazamento=[]
OK    C11 visitante POST: HTTP 303 -> /entrar vazamento=[]
OK    C11 cookie falso GET: HTTP 303 -> /entrar vazamento=[]
OK    C11 cookie falso POST: HTTP 303 -> /entrar vazamento=[]
OK    C11 ingresso intacto: confirmed|t
```

### C03 (parte 2)

```text
  45.5 s: Confirmados=3 | Pendentes=0 | Check-ins=2 | Vagas disponíveis=2 | Receita=R$ 350,00 | Estornados=0
OK    C03 após 45 s
OK    C05 final 0004 já recusado: HTTP 200 mensagens=["Ingresso não confirmado"]
```

### C09

```text
  evento evt_m28hxwxrwc2mo1nc "Simultâneos" lotação 20 R$ 100,00 publicado
  buy evt_m28hxwxrwc2mo1nc final 0001 partner -> B7YU32S9 pending partner 10000
OK    C09 rodada 1 B7YU32S9: {"200 Entrada liberada":1,"200 Ingresso já utilizado":9}
  buy evt_m28hxwxrwc2mo1nc final 0001 web -> WRW5PXF2 pending web 10000
OK    C09 rodada 2 WRW5PXF2: {"200 Ingresso já utilizado":9,"200 Entrada liberada":1}
  buy evt_m28hxwxrwc2mo1nc final 0001 partner -> XPATE8B9 pending partner 10000
OK    C09 rodada 3 XPATE8B9: {"200 Ingresso já utilizado":9,"200 Entrada liberada":1}
  buy evt_m28hxwxrwc2mo1nc final 0001 web -> JMH4384D pending web 10000
OK    C09 rodada 4 JMH4384D: {"200 Ingresso já utilizado":9,"200 Entrada liberada":1}
  buy evt_m28hxwxrwc2mo1nc final 0001 partner -> PPQPY4U6 pending partner 10000
OK    C09 rodada 5 PPQPY4U6: {"200 Entrada liberada":1,"200 Ingresso já utilizado":9}
  buy evt_m28hxwxrwc2mo1nc final 0001 web -> HB6G9C8U pending web 10000
OK    C09 rodada 6 HB6G9C8U: {"200 Ingresso já utilizado":9,"200 Entrada liberada":1}
  painel: Confirmados=6 | Pendentes=0 | Check-ins=6 | Vagas disponíveis=14 | Receita=R$ 600,00 | Estornados=0
OK    C09 painel
```

### HTML de um check-in
`curl` com a sessão do organizador A e `code=b2a65vsa` no evento de C02, após os outros itens (trecho):

```html
      <h1>Show F06</h1>
      <p><a href="/organizador">Voltar para meus eventos</a></p>
      
      <p class="notice" role="status"><strong>Entrada liberada</strong></p>
      <section>
    <h2>Dados do evento</h2>
    <dl>
      <dt>Estado</dt><dd>Publicado</dd>
      <dt>Data</dt><dd>05/12/2027 21:00</dd>
      <dt>Local</dt><dd>Bar do Zé</dd>
      <dt>Lotação</dt><dd>5</dd>
      <dt>Preço</dt><dd>R$ 150,00</dd>
    </dl>
  </section>
      <section>
    <h2>Painel</h2>
    <dl>
      <dt>Confirmados</dt><dd data-metric="confirmed">3</dd>
      <dt>Pendentes</dt><dd data-metric="pending">0</dd>
      <dt>Check-ins</dt><dd data-metric="checkins">3</dd>
      <dt>Vagas disponíveis</dt><dd data-metric="available">2</dd>
      <dt>Receita</dt><dd data-metric="revenue">R$ 350,00</dd>
      <dt>Estornados</dt><dd data-metric="refunded">0</dd>
    </dl>
  </section>
      <section>
      <h2>Check-in</h2>
      <form class="stack" method="post" action="/organizador/eventos/evt_ejonr74zk437kd50/check-in">
        <label for="code">Código do ingresso</label>
```

### C13
`CATRACA_PROJECT=catraca-eval-f06 npm run gates`, com o ambiente de `up` já derrubado. Primeira tentativa, saída 1, antes de rodar qualquer checagem:

```text
> catraca@0.1.0 gates
> node scripts/gates.mjs
 Image catraca-eval-f06-gates-gates Building
failed to fetch metadata: exit status 2
Gates: FALHARAM.
```

Segunda tentativa, saída 0 (fim da saída):

```text
✔ X-01-03: buy e show trazem o ingresso, com e sem usuário (1401.895443ms)
✔ AC3: duas rajadas de 30 em processos diferentes dão 5 vendas no total (1411.893073ms)
✔ uso errado sai com código 1 (925.662112ms)
ℹ tests 96
ℹ suites 0
ℹ pass 96
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 13061.042498
===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes
 Container catraca-eval-f06-gates-db-1 Stopping
 Container catraca-eval-f06-gates-db-1 Stopped
 Container catraca-eval-f06-gates-db-1 Removing
 Container catraca-eval-f06-gates-db-1 Removed
 Network catraca-eval-f06-gates_default Removing
 Network catraca-eval-f06-gates_default Removed
Gates: passaram.
```

## Tentativas extras

### X1 todos os status, dois canais, reembolso com check-in (status alterados no banco)

```text
  evento evt_qpg3e08mcc46yare "Todos os status" lotação 10 R$ 100,00 publicado
  buy evt_qpg3e08mcc46yare final 0001 partner -> W7T7X7PP pending partner 10000
  buy evt_qpg3e08mcc46yare final 0001 web -> 9JKHSHEY pending web 10000
  buy evt_qpg3e08mcc46yare final 0001 partner -> AV9Y29S6 pending partner 10000
  buy evt_qpg3e08mcc46yare final 0001 web -> Y7DSCUW7 pending web 10000
  buy evt_qpg3e08mcc46yare final 0001 partner -> APDFHSPA pending partner 10000
  buy evt_qpg3e08mcc46yare final 0002 partner -> 8YPEQXQ6 pending partner 10000
  antes : Confirmados=5 | Pendentes=0 | Check-ins=3 | Vagas disponíveis=5 | Receita=R$ 500,00 | Estornados=0
  depois: Confirmados=3 | Pendentes=0 | Check-ins=2 | Vagas disponíveis=7 | Receita=R$ 300,00 | Estornados=2
OK    X1 painel (2 estornados, 1 com check-in; 1 cancelado; 1 recusado)
OK    X1 estornado com check-in, evento não cancelado: HTTP 200 mensagens=["Ingresso não confirmado"]
OK    X1 cancelado: HTTP 200 mensagens=["Ingresso não confirmado"]
```

### X2 check-in em rascunho, por requisição direta

```text
  evento evt_d9004ty9y9zg9po9 "Rascunho" lotação 5 R$ 100,00 rascunho
OK    X2: HTTP 200 mensagens=["Ingresso inválido para este evento"]
OK    X2 rascunho não mostra o campo de check-in
```

### X3 cancelamento em andamento: check-in espera a trava e vê o cancelamento

```text
  evento evt_kx11ompzpts6o299 "Disputa" lotação 5 R$ 100,00 publicado
  buy evt_kx11ompzpts6o299 final 0001 partner -> W6KU443Y pending partner 10000
  resposta após 2388 ms
OK    X3: HTTP 200 mensagens=["Evento cancelado"]
OK    X3 sem check-in gravado
  evento cancelado só no banco: Confirmados=1 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=0 | Receita=R$ 100,00 | Estornados=0
OK    X3 vagas 0 em cancelado
  GET em cancelado, mensagens: []
```

### X4 compras, edições e check-ins simultâneos

```text
  evento evt_80fsb0jdaoyaemm7 "Carga" lotação 30 R$ 100,00 publicado
  buy evt_80fsb0jdaoyaemm7 final 0001 partner -> 3TMUJ6FS pending partner 10000
  buy evt_80fsb0jdaoyaemm7 final 0001 partner -> QQ6XV4WB pending partner 10000
  buy evt_80fsb0jdaoyaemm7 final 0001 partner -> RVCFU9PF pending partner 10000
  burst: {"accepted":27,"sold_out":13} respostas: {"200 Entrada liberada":3,"200 Ingresso já utilizado":47,"303 ":10}
OK    X4 27 vendas, 3 entradas, nenhum 5xx
  painel: Confirmados=30 | Pendentes=0 | Check-ins=3 | Vagas disponíveis=0 | Receita=R$ 5.700,00 | Estornados=0 | banco: 30|570000
OK    X4 receita bate com o banco
```

### X5 receita acima do limite de integer

```text
  evento evt_1fdbol44q3z6d74x "Caro" lotação 50 R$ 1.000.000,00 publicado
   Confirmados=25 | Pendentes=0 | Check-ins=0 | Vagas disponíveis=25 | Receita=R$ 25.000.000,00 | Estornados=0
OK    X5
```

### X6 edição rejeitada e lotação igual às vagas ocupadas

```text
OK    X6 lotação 2: HTTP 422 Confirmados=3 | Pendentes=0 | Check-ins=2 | Vagas disponíveis=7 | Receita=R$ 300,00 | Estornados=2
OK    X6 lotação 3 e preço 500,00: HTTP 303 Confirmados=3 | Pendentes=0 | Check-ins=2 | Vagas disponíveis=0 | Receita=R$ 300,00 | Estornados=2
```

### X7 página depois do check-in, recarregada por GET

```text
OK    X7 sem mensagem
OK    X7 GET /check-in: HTTP 404
OK    X7 POST em evento evt_zzzzzzzzzzzzzzzz: HTTP 404
OK    X7 POST em evento abc: HTTP 404
OK    X7 POST em evento %00: HTTP 404
```

### X8 caractere nulo no meio de um código válido

```text
   200 ["Entrada liberada"]
```

### X9 check-in disputando com a aprovação do gateway

```text
  evento evt_ant0vrxkl30jwnw2 "Aprovação" lotação 5 R$ 100,00 publicado
  buy evt_ant0vrxkl30jwnw2 final 0001 partner -> EV8B9KEK pending partner 10000
  sequência: ["Ingresso não confirmado","Entrada liberada","Ingresso já utilizado"]
OK    X9
```

O log do `app` terminou só com a linha de início, sem erro registrado.

## Defeitos

Nenhum defeito que viole critério do PRD.

### Observações não bloqueantes

1. **Caractere nulo no meio de um código válido é ignorado (X8).** `code=ABCD%00EFGH` equivale a `ABCDEFGH` e libera a entrada, porque `formField` (F01) remove o nulo de qualquer campo. O PRD só prevê ignorar espaços nas pontas e maiúsculas. Não reprova: um formulário no navegador não envia esse caractere, quem o envia já tem o código válido, e `%00` sozinho ou em código inexistente dá a mensagem esperada em C06. Para reproduzir: `POST /organizador/eventos/:id/check-in` com `%00` no meio de um código confirmado.
2. **Corpo fora do formato do formulário não chega ao check-in (C06, linhas `extra corpo`).** Corpo de 2 MB responde 413 e JSON malformado responde 400, com a página genérica e sem a mensagem do check-in. Nenhum é 500, e um código de 1.000.000 de caracteres ainda recebe a mensagem correta.

## Encerramento
`CATRACA_PROJECT=catraca-eval-f06 CATRACA_PORT=3206 npm run reset` saiu com 0; não restou contêiner nem volume do projeto.
