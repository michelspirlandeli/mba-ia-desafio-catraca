# F04: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F04. Compra na vitrine e Meus ingressos |
| Data e hora | 2026-12-19 15:13:09 -0300 |
| Commit avaliado | `f2b5ac897bfeb6b8e63c3a5a60ba769d6f0a169a` |
| Branch | `feat/f04-compra-vitrine` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. Worktree da feature, com `CATRACA_PROJECT=catraca-eval-f04` e `CATRACA_PORT=3204` |
| Host | Windows 11, Git Bash, Node v20.20.1 |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE=1`, lido no contêiner) |

A árvore estava limpa antes e depois dos testes (`git status --short` sem saída).

## Veredito: APROVADA

Os 11 itens do contrato passaram, e nenhuma tentativa extra violou critério do PRD (F04-AC1 a AC4, X-01-04, X-02-04, X-03-04). Nenhum defeito encontrado.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | Conta nova: 303 para `/meus-ingressos`, com evento, código e `Pendente`; `Confirmado` na tela 3,45 s após o envio |
| C02 | Passou | `TFRWMY39` na tela e no banco |
| C03 | Passou | Com pendente lento, três páginas com `Ingressos esgotados` e sem formulário; `POST` 409 com a mensagem; 1 ingresso no banco |
| C04 | Passou | Texto ausente do HTML inteiro para participante, visitante e organizador |
| C05 | Passou | Visitante: convite e 303 para `/entrar`; organizador: sem formulário e 403; nenhum ingresso novo |
| C06 | Passou | As cinco entradas do contrato e outras sete dão 422 com mensagem, sem eco nem ingresso; nenhum 500 |
| C07 | Passou | Outra conta não vê o ingresso; visitante 303; organizador 403 |
| C08 | Passou | Rascunho: 404 e 404, zero ingressos; publicado: na vitrine, com formulário, e vende |
| C09 | Passou | `Recusado` na tela 4,45 s após o envio; a página volta a ter 1 vaga e a compra seguinte é aceita |
| C10 | Passou | 5 rodadas em eventos novos: sempre 3 respostas 303, 7 respostas 409 e 3 ingressos |
| C11 | Passou | Saída 0: tipos, lint e 93 testes |

## Evidências

### Método
Scripts Node no host usaram a aplicação só por HTTP, com os mesmos formulários da interface: cadastro em `/cadastro`, entrada em `/entrar`, criação e publicação de evento como Organizador A em `/organizador/eventos`, compra em `/eventos/:id/comprar`. O banco foi lido por `docker compose -p catraca-eval-f04 exec -T db psql`; só a tentativa X6 escreveu nele. As linhas `OK`/`FALHA` são as comparações dos scripts. Cada página aparece pelo conteúdo de `<main>`, com os espaços reduzidos. Os tempos entre parênteses são da resposta HTTP.

Os cartões válidos são `411122223333` seguido do final indicado. O e-mail de teste é fictício. Nenhuma chamada ao Docker precisou de repetição.

Os eventos lentos de C03 foram comprados primeiro e conferidos no fim, para agrupar a espera; por isso C03 abre a saída.

### Ambiente
`CATRACA_PROJECT=catraca-eval-f04 CATRACA_PORT=3204 npm run up`, primeira tentativa:

```text
 Container catraca-eval-f04-db-1 Healthy 
 Container catraca-eval-f04-app-1 Healthy 

Catraca no ar: http://localhost:3204
```

### C01 a C10
Saída completa do script. As seções estão na ordem de execução.

```text
## C03
  compra 0003: 303 -> /meus-ingressos (11 ms)
  compra 0004: 303 -> /meus-ingressos (12 ms)
  GET outro participante: 200 (10 ms) | <h1>C03 lento aprova</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p class="notice">Ingressos esgotados</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    outro participante: mensagem e sem formulário
  GET visitante: 200 (5 ms) | <h1>C03 lento aprova</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p class="notice">Ingressos esgotados</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    visitante: mensagem e sem formulário
  GET organizador: 200 (7 ms) | <h1>C03 lento aprova</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p class="notice">Ingressos esgotados</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    organizador: mensagem e sem formulário
  GET próprio comprador: 200 (5 ms) | <h1>C03 lento aprova</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p class="notice">Ingressos esgotados</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    próprio comprador: mensagem e sem formulário
  POST outro: 409 (10 ms) | <h1>C03 lento aprova</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p class="notice">Ingressos esgotados</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    409 com mensagem, sem formulário
  POST outro, cartão 123 em esgotado: 422 (6 ms) | <h1>C03 lento aprova</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p class="error" role="alert">Informe um número de cartão com 16 dígitos.</p><p class="notice">Ingressos esgotados</p> <p><a href="/">Ver todos os eventos</a></p>
  POST visitante: 303 -> /entrar (3 ms)
  banco: tkt_1gffve3cjet04uuo|pending|YWF2JPAP
  OK    um ingresso no evento
## C01
  POST compra: 303 -> /meus-ingressos (11 ms)
  OK    303 /meus-ingressos
  GET /meus-ingressos: 200 (7 ms) | <h1>Meus ingressos</h1> <article> <h2>C01 Show</h2> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Status</dt><dd>Pendente</dd> <dt>Código</dt><dd>TFRWMY39</dd> </dl> </article>
  OK    evento e Pendente
  depois: <h1>Meus ingressos</h1> <article> <h2>C01 Show</h2> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Status</dt><dd>Confirmado</dd> <dt>Código</dt><dd>TFRWMY39</dd> </dl> </article>
  OK    Confirmado em 3451 ms
## C02
  tela: TFRWMY39 | banco: TFRWMY39|confirmed|web|t
  OK    código igual, canal web, dono certo
## C04
  OK    participante: texto ausente no HTML inteiro
  OK    visitante: texto ausente no HTML inteiro
  OK    organizador: texto ausente no HTML inteiro
## C05
  GET visitante: 200 (5 ms) | <h1>C01 Show</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>4</dd> </dl> <p class="notice"><a href="/entrar">Entre</a> ou <a href="/cadastro">crie uma conta</a> para comprar.</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    convite, sem formulário
  POST visitante: 303 -> /entrar (3 ms)
  OK    303 /entrar
  GET organizador: 200 (4 ms) | <h1>C01 Show</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>4</dd> </dl> <p class="notice">Contas de organizador não compram ingressos.</p> <p><a href="/">Ver todos os eventos</a></p>
  OK    sem formulário
  POST organizador: 403 (3 ms) | <h1>Acesso negado</h1> <p>Sua conta não tem acesso a esta área.</p>
  OK    403
  OK    nenhum ingresso novo
## C06
  OK    123: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    vazio: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    17 dígitos: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    15 dígitos: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    letras: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    campo ausente: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    sem corpo: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    repetido: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    dígitos fullwidth: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    quebra no meio: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    HTML: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    JSON número: 422, eco=false, Informe um número de cartão com 16 dígitos.
  OK    JSON inválido: 400
  OK    text/xml: 415
  OK    2 MB: 413
  OK    percent inválido: 422
  OK    ingressos no evento continuam 1
## C07
  outra conta: 200 (13 ms) | <h1>Meus ingressos</h1> <p>Você ainda não tem ingressos. <a href="/">Ver eventos</a></p>
  OK    sem o ingresso
  OK    parâmetros na URL ignorados
  visitante: 303 -> /entrar (1 ms)
  OK    303
  organizador: 403 (3 ms) | <h1>Acesso negado</h1> <p>Sua conta não tem acesso a esta área.</p>
  OK    403
## C08
  GET participante: 404 (5 ms) | <h1>Página não encontrada</h1> <p>O endereço não existe ou não está disponível.</p>
  OK    404 sem dados
  GET visitante: 404 (4 ms) | <h1>Página não encontrada</h1> <p>O endereço não existe ou não está disponível.</p>
  OK    404 sem dados
  GET organizador dono: 404 (3 ms) | <h1>Página não encontrada</h1> <p>O endereço não existe ou não está disponível.</p>
  OK    404 sem dados
  POST: 404 (7 ms) | <h1>Página não encontrada</h1> <p>O endereço não existe ou não está disponível.</p>
  OK    404 sem ingresso
  OK    cartão inválido em rascunho: 404
  OK    fora da vitrine
  publicar: 303
  OK    link na vitrine
  GET participante: 200 (4 ms) | <h1>C08 Rascunho</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>2</dd> </dl> <form class="stack" method="post" action="/eventos/evt_ho6lgjrmd136bazm/comprar"> <label for="cardNumber">Número do cartão (16 dígitos)</label> <input id="cardNumber" name="cardNumber" inputmode="numeric" autocomplete="off"> <button type="submit">Comprar ingresso</button> </form> <p><a href="/">Ver todos os eventos</a></p>
  OK    página com formulário
  POST: 303 -> /meus-ingressos (7 ms)
  OK    vende
## C09
  POST 0002: 303 -> /meus-ingressos (9 ms)
  OK    esgotado enquanto pendente
   <h1>Meus ingressos</h1> <article> <h2>C09 Recusa</h2> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Status</dt><dd>Recusado</dd> <dt>Código</dt><dd>8AUC4XY4</dd> </dl> </article>
  OK    Recusado em 4447 ms
  GET depois: 200 (6 ms) | <h1>C09 Recusa</h1> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Local</dt><dd>Bar X</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>1</dd> </dl> <form class="stack" method="post" action="/eventos/evt_2cam4autmrjlneot/comprar"> <label for="cardNumber">Número do cartão (16 dígitos)</label> <input id="cardNumber" name="cardNumber" inputmode="numeric" autocomplete="off"> <button type="submit">Comprar ingresso</button> </form> <p><a href="/">Ver todos os eventos</a></p>
  OK    voltou a vender
  OK    nova compra aceita
## C10
  OK    rodada 1: {"303":3,"409":7}, linhas 3
  OK    rodada 2: {"303":3,"409":7}, linhas 3
  OK    rodada 3: {"303":3,"409":7}, linhas 3
  OK    rodada 4: {"303":3,"409":7}, linhas 3
  OK    rodada 5: {"303":3,"409":7}, linhas 3
## Lentos (continuação C03)
  aos 29 s: [ 'Pendente', 'Pendente' ]
  aos 41 s: [ 'Confirmado', 'Recusado' ]
  OK    resposta lenta
  OK    confirmado continua esgotado
  OK    recusado lento volta a vender
  tempos: C03 lento aprova|confirmed|37.99
          C03 lento recusa|declined|32.51
          C01 Show|confirmed|3.38
          C08 Rascunho|confirmed|2.54
          C09 Recusa|declined|4.36
          C09 Recusa|confirmed|4.16

FALHAS: 0
```

Em "tempos", a última coluna é `settled_at − created_at`, em segundos, pelo relógio do banco.

### C11
`CATRACA_PROJECT=catraca-eval-f04 npm run gates`, depois de derrubar o ambiente para poupar memória; primeira tentativa, código de saída 0. Fim da saída:

```text
ℹ tests 93
ℹ suites 0
ℹ pass 93
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 17020.035328
===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes
Gates: passaram.
```

## Tentativas extras

| Tentativa | Resultado |
|---|---|
| C06 ampliado: 15 dígitos, sem corpo, campo repetido, dígitos não ASCII, quebra de linha, HTML, JSON numérico | 422 sem ingresso |
| JSON inválido, `text/xml`, corpo de 2 MB, percent-encoding inválido | 400, 415, 413 e 422; nenhum 500 |
| Recusa lenta (final 0004) na lotação 1 | Pendente aos 29 s, recusado em 32,51 s, e a página volta a vender |
| X1: nome do evento e da conta com HTML | Escapados |
| X2: identificadores malformados | 404, 400 ou 414 |
| X3: seis `POST` simultâneos da mesma conta na lotação 1 | Uma venda |
| X4: preço, canal, dono e quantidade forjados no corpo | Ignorados: um ingresso `web` de 10000 centavos |
| X5: editar preço e lotação entre compras | 10000 e 15000; reduzir a lotação a 2 esgota, ampliar volta a vender |
| X6: evento marcado como cancelado no banco | `GET` e `POST` 404; `Meus ingressos` mostra `Estornado` e `Cancelado` |
| X7: compra com a sessão encerrada | 303 para `/entrar`, sem ingresso |
| X8: link na navegação | Só para participante |
| X9: ondas de 30 participantes na lotação 5, com cartões 0001 e 0002, por 12 s | Nunca mais de 5 vagas ocupadas; só 303 e 409 |
| Números de cartão usados, procurados no `pg_dump` e nos logs | Nenhuma ocorrência |

```text
## X1 escape
  POST: 303 -> /meus-ingressos (20 ms)
  OK    nome do evento e do usuário escapados em Meus ingressos
  OK    escapado na página do evento
## X2 identificadores ruins
  OK    evt_x: GET 404 POST 404
  OK    x%27--: GET 404 POST 404
  OK    %00: GET 404 POST 404
  OK    %ff: GET 400 POST 400
  OK    ..%2f: GET 404 POST 404
  OK    EVT_TFV41ZOLW60CALDM: GET 404 POST 404
  OK    evt_aaaaaaaaaaaaaaaaaaaaaaaaaa: GET 414 POST 414
  GET /comprar: 404
## X3 mesmo participante, 6 POST simultâneos, lotação 1
   303 409 409 409 409 409
  OK    uma venda
## X4 preço e papel forjados no corpo
   303 web|10000|p3881692@ex.test|1
  OK    um ingresso
## X5 mudança de preço
   10000 15000
   <h1>Meus ingressos</h1> <article> <h2>X4 novo nome</h2> <dl> <dt>Data</dt><dd>11/04/2027 21:30</dd> <dt>Status</dt><dd>Pendente</dd> <dt>Código</dt><dd>XVCGW4N5</dd> </dl> </article><article> <h2>X4 novo nome</h2> <dl> <dt>Data</dt><dd>11/04/2027 21:30</dd> <dt>Status</dt><dd>Pendente</dd> <dt>Código</dt><dd>FTTRWPHD</dd> </dl> </article><article> <h2>X3</h2> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Status</dt><dd>Pendente</dd> <dt>Código</dt><dd>RCBNPUBS</dd> </dl> </article><article> <h2>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &#39;q&#39;</h2> <dl> <dt>Data</dt><dd>10/03/2027 20:00</dd> <dt>Status</dt><dd>Confirmado</dd> <dt>Código</dt><dd>8WMFBACN</dd> </dl> </article>
  OK    mais recentes primeiro
  OK    lotação reduzida a 2 com 2 ocupadas: esgotado
  OK    lotação ampliada: volta a vender
## X6 evento cancelado (marcado no banco)
  OK    GET 404 POST 404
  OK    Meus ingressos mostra 2 Estornado
  OK    rótulo Cancelado
## X7 sessão encerrada
  OK    POST após sair: 303 /entrar
## X8 navegação
  OK    link do participante (seed)
  OK    ausente para visitante e organizador
  lista vazia: 200 (4 ms) | <h1>Meus ingressos</h1> <p>Você ainda não tem ingressos. <a href="/">Ver eventos</a></p>
## X9 disputa de 30 participantes na lotação 5 com cartão recusado, repetida
  respostas {"303":10,"409":680} máximo ocupado 5
  OK    nunca passa de 5

FALHAS: 0
```

## Defeitos

Nenhum.

Observações não bloqueantes, fora dos critérios:

1. Em evento esgotado, um cartão inválido responde 422 com a mensagem do cartão e também `Ingressos esgotados`, sem formulário. O texto corresponde à situação real e há teste do implementador para isso.
2. O visitante que entra a partir do convite da página do evento vai para a vitrine, não de volta ao evento. Nem o PRD nem o contrato pedem o retorno.

## Encerramento
`npm run reset` saiu com 0. Depois dele e dos gates não restou contêiner, volume nem rede de `catraca-eval-f04`.
