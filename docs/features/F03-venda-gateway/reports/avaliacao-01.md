# F03: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F03. Núcleo de venda e gateway |
| Data e hora | 2026-12-19 15:00:04 -0300 |
| Commit avaliado | `cbdc65bdd5c45af7e2cbeada4a97c776b389eb3a` |
| Branch | `feat/f03-venda` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. Execução no próprio checkout, com `CATRACA_PROJECT=catraca-eval-f03` e `CATRACA_PORT=3203` |
| Host | Windows 11, Git Bash, Node v20.20.1, Docker 29.7.2 |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE=1`, lido no contêiner) |

A árvore estava limpa antes e depois dos testes (`git status --short` sem saída).

## Veredito: APROVADA

Os 16 itens do contrato passaram. Nenhuma tentativa extra violou critério de F03-AC1 a AC6, X-01-03 nem X-02-03a a c. Há uma observação não bloqueante sobre o limite de 5 s sob carga extrema.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | Comando inteiro em 505 ms, com a resposta do gateway marcada para 3,17 s; `pending`, código `85MR7WQC`, 10000 centavos; 1 linha |
| C02 | Passou | Duas vendas e duas recusas `sold_out`, com os pendentes lentos; 2 linhas |
| C03 | Passou | 5 eventos novos: sempre 5 vendas, 25 `sold_out` e 5 linhas |
| C04 | Passou | 3 rodadas com dois processos: 5+0, 5+0 e 4+1 vendas; 55 recusas e 5 linhas em cada |
| C05 | Passou | 0001 confirmado em 3,38 s; 0002 recusado em 2,75 s; 9999 recusado em 3,14 s |
| C06 | Passou | 0003 confirmado em 38,03 s; 0004 recusado em 35,65 s; pendentes em todas as leituras antes disso |
| C07 | Passou | `sold_out` com a vaga ocupada; depois da recusa a página mostra 1 vaga e a compra é aceita |
| C08 | Passou | 15 e 17 dígitos, letras, vazio e outras variações (espaços, hífens, dígito não ASCII, quebra de linha): `invalid_card`, nenhuma linha |
| C09 | Passou | Dois `cancelled` (aprovação e recusa tardias) e um `refunded` não mudaram |
| C10 | Passou | Reinício cerca de 6 s após a compra; confirmado em 31,40 s |
| C11 | Passou | `web` com o id do usuário da seed; `partner` sem usuário |
| C12 | Passou | `event_not_available` em rascunho, inexistente e cancelado; aceito no publicado |
| C13 | Passou | 422 com a linha do evento idêntica; 303; 303 e 1 vaga na vitrine e na página |
| C14 | Passou | 10000 e 15000 |
| C15 | Passou | Nenhuma ocorrência no `pg_dump` completo nem nos logs de `app` e `db` |
| C16 | Passou | Saída 0 na segunda tentativa: tipos, lint e 80 testes. A primeira caiu na CLI do Docker do host |

## Evidências

### Método
Scripts Node no host criaram e editaram os eventos por requisições HTTP aos formulários da interface, com a sessão do Organizador A, e chamaram a CLI por `docker compose -p catraca-eval-f03 exec -T app node src/cli/tickets.ts …`. O banco foi lido (e alterado só para marcar `cancelled_at` e os status `cancelled` e `refunded`, em C09 e C12) por `docker compose … exec -T db psql`. As linhas `OK`/`FALHA` são as comparações dos scripts. Nas tabelas de tempo, a última coluna é `settled_at − created_at`, em segundos, pelo relógio do banco. Só linhas em branco foram removidas das saídas.

Os cartões usados são `411122223333` seguido do final 0001, 0002, 0003, 0004 ou 9999. As esperas longas de C02, C06, C09 e C13 correram juntas, em eventos diferentes; a de C10 correu separada, porque reinicia a aplicação.

O sha256 de `src/{tickets,payments,events,cli}/*.ts` e `migrations/*.sql` dentro do contêiner é igual ao do checkout (`135d4092…97a4e`).

### Ambiente
`CATRACA_PROJECT=catraca-eval-f03 CATRACA_PORT=3203 npm run up` funcionou na primeira tentativa. Nenhuma chamada à CLI de ingressos nem ao banco precisou de repetição; só o C16 precisou.

```text
 Container catraca-eval-f03-db-1 Healthy 
 Container catraca-eval-f03-app-1 Healthy 

Catraca no ar: http://localhost:3203

real	0m6.819s
```

### C01
```text
buy evt_lquuovzwirbhhham 4111222233330001 -> exit 0 em 505 ms {
  "ok": true,
  "ticket": {
    "id": "tkt_smgvddqhisrc1ru0",
    "eventId": "evt_lquuovzwirbhhham",
    "code": "85MR7WQC",
    "status": "pending",
    "channel": "partner",
    "buyerUserId": null,
    "buyerEmail": "cliente@parceiro.test",
    "priceCents": 10000,
    "checkedInAt": null,
    "createdAt": "2026-12-19T17:54:02.510Z"
  }
}
show em 639 ms {
  "id": "tkt_smgvddqhisrc1ru0",
  "eventId": "evt_lquuovzwirbhhham",
  "code": "85MR7WQC",
  "status": "pending",
  "channel": "partner",
  "buyerUserId": null,
  "buyerEmail": "cliente@parceiro.test",
  "priceCents": 10000,
  "checkedInAt": null,
  "createdAt": "2026-12-19T17:54:02.510Z"
}
linhas: 1 | latência interna (created_at -> respond_at): pending|85MR7WQC|10000|00:00:03.167105
OK    C01
```

### C02
Quatro `buy` com final 0003 em lotação 2.
```text
["ok pending","ok pending","sold_out","sold_out"]
OK    linhas pending|2
```
Ao fim da espera os dois foram confirmados (37,53 s e 36,83 s).

### C03
`burst <evento> 4111222233330001 30`
```text
rodada 1 evt_u9l8gamicf5wldra {"accepted":5,"sold_out":25} linhas 5
OK    rodada 1
rodada 2 evt_60qm1a51ghqt7rgv {"accepted":5,"sold_out":25} linhas 5
OK    rodada 2
rodada 3 evt_9w2wazqg2e5idjfq {"accepted":5,"sold_out":25} linhas 5
OK    rodada 3
rodada 4 evt_ovimvxcxq84mz5f2 {"accepted":5,"sold_out":25} linhas 5
OK    rodada 4
rodada 5 evt_7jj1kwv87b08f7us {"accepted":5,"sold_out":25} linhas 5
OK    rodada 5
```

### C04
Dois `docker compose exec` simultâneos, cada um com o seu processo Node (A e B). As rodadas 1 e 2 deram todas as vagas a um processo; a rodada 3 e a tentativa extra com lotação 50 mostram os dois vendendo intercalados.
```text
rodada 1 evt_908hsqg7lqqhuepd A= {"accepted":5,"sold_out":25} B= {"sold_out":30} linhas 5
OK    rodada 1
rodada 2 evt_bvojxkvc48mkub0u A= {"sold_out":25,"accepted":5} B= {"sold_out":30} linhas 5
OK    rodada 2
rodada 3 evt_gou98e02z9zqk33c A= {"sold_out":26,"accepted":4} B= {"sold_out":29,"accepted":1} linhas 5
OK    rodada 3
```

### C05
```text
final 0001: 0.5s pending | 1.5s pending | 2.5s pending | 3.5s confirmed ; mudou no banco após 3.38 s
OK    confirmed
final 9999: 0.5s pending | 1.5s pending | 2.5s pending | 3.5s declined ; mudou no banco após 3.14 s
OK    declined
final 0002: 0.5s pending | 1.5s pending | 2.5s pending | 3.5s declined ; mudou no banco após 2.75 s
OK    declined
```

### C06
Leituras de `show`: segundos desde a compra e status. O intervalo real ficou em cerca de 1,5 s, porque cada leitura abre um processo no contêiner.
```text
0003: 3.0 pending | 4.5 pending | 5.9 pending | 7.4 pending | 8.8 pending | 10.3 pending | 11.7 pending | 13.2 pending | 14.6 pending | 16.1 pending | 17.5 pending | 18.9 pending | 20.4 pending | 21.8 pending | 23.3 pending | 24.8 pending | 26.3 pending | 27.7 pending | 29.1 pending | 30.5 pending | 32.0 pending | 33.4 pending | 34.8 pending | 36.3 pending | 37.7 pending | 39.1 confirmed
0004: 2.7 pending | 4.1 pending | 5.6 pending | 7.0 pending | 8.5 pending | 9.9 pending | 11.4 pending | 12.8 pending | 14.3 pending | 15.7 pending | 17.1 pending | 18.6 pending | 20.0 pending | 21.5 pending | 23.0 pending | 24.4 pending | 25.9 pending | 27.3 pending | 28.8 pending | 30.2 pending | 31.6 pending | 33.0 pending | 34.5 pending | 35.9 declined | 37.3 declined | 38.8 declined
tkt_9hvzypryrer6egs9|confirmed|t|38.03
tkt_ipt7oivwcfy3oqpz|declined|f|35.65
OK    C06
```

### C07
```text
1a compra (0002) {
  "ok": true,
  "ticket": {
    "id": "tkt_zc0ev5ty6jsanftx",
    "eventId": "evt_vpx2cm03no9j0k49",
    "code": "7RRC6NFR",
    "status": "pending",
    "channel": "partner",
    "buyerUserId": null,
    "buyerEmail": "cliente@parceiro.test",
    "priceCents": 10000,
    "checkedInAt": null,
    "createdAt": "2026-12-19T17:54:15.877Z"
  }
}
2a com a vaga ocupada {
  "ok": false,
  "reason": "sold_out"
}
OK    sold_out enquanto pendente
página 200 <h1>C07</h1> <dl> <dt>Data</dt><dd>10/06/2027 20:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>0</dd> </dl> <p><a href="/">Ver todos os eventos</a></p>
linhas declined|1 página 200 <h1>C07</h1> <dl> <dt>Data</dt><dd>10/06/2027 20:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>1</dd> </dl> <p><a href="/">Ver todos os eventos</a></p>
3a após a recusa {
  "ok": true,
  "ticket": {
    "id": "tkt_gvwjuaxuhduig2fb",
    "eventId": "evt_vpx2cm03no9j0k49",
    "code": "93NJPC3H",
    "status": "pending",
    "channel": "partner",
    "buyerUserId": null,
    "buyerEmail": "cliente@parceiro.test",
    "priceCents": 10000,
    "checkedInAt": null,
    "createdAt": "2026-12-19T17:54:22.099Z"
  }
}
OK    aceita após recusa
OK    4a sold_out
linhas declined|1 pending|1
```

### C08
```text
buy "411122223333000" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "41112222333300011" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "41112222abcd0001" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "4111 2222 3333 0001" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "4111-2222-3333-0001" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "411122223333000१" -> {"ok":false,"reason":"invalid_card"}
OK    
buy " 4111222233330001" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "4111222233330001\n" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "+411122223333001" -> {"ok":false,"reason":"invalid_card"}
OK    
buy "1e15000000000001" -> {"ok":false,"reason":"invalid_card"}
OK    
web 15 dígitos {"ok":false,"reason":"invalid_card"}
OK    linhas 0
```
Só letras, em outro evento (o último número é a contagem de linhas):
```text
C08 extra abcdefghijklmnop {"ok":false,"reason":"invalid_card"} 0
C08 extra letras {"ok":false,"reason":"invalid_card"} 0
```

### C09
Três compras lentas no mesmo evento (0003, 0004 e 0003). Logo depois, as duas primeiras foram marcadas como `cancelled` e a terceira como `refunded`. A terceira coluna é a resposta do gateway (`t` aprovou, `f` recusou); a última mostra que ela chegou depois.
```text
tkt_flzp6z058m7a3ti7|cancelled|t|35.95
tkt_3r8v8mp9i15uuv0y|cancelled|f|35.77
tkt_z2uzdkggsd2szuz0|refunded|t|32.94
show {"id":"tkt_flzp6z058m7a3ti7","eventId":"evt_fyhs96z0lo3leuug","code":"X7YEFJ93","status":"cancelled","channel":"partner","buyerUserId":null,"buyerEmail":"cliente@parceiro.test","priceCents":10000,"checkedInAt":null,"createdAt":"2026-12-19T17:54:59.889Z"}
OK    C09 cancelled|2 refunded|1
C02 ao fim: tkt_bd4uokjq8wtln0ik|confirmed|t|37.53
tkt_cbse9zy4itjati6n|confirmed|t|36.83
```

### C10
```text
comprado tkt_m1x8djtr15jie4xy final 0003; tkt_xq36lt8nns38u9kh final 0004
6.6s restart app exit 0 iniciado em 2026-12-19T17:56:11.188714165Z RestartCount=0
6.7s show após o reinício: pending
```
Estado final (a leitura foi feita aos 57 s, depois das tentativas extras; a hora da mudança é a do banco):
```text
57.0s show: confirmed 
tkt_m1x8djtr15jie4xy|confirmed|t|31.40
tkt_xq36lt8nns38u9kh|declined|f|38.14
OK    C10
```

### C11
```text
{
  "ok": true,
  "ticket": {
    "id": "tkt_0wbtcx0e0h6m4uvs",
    "eventId": "evt_er6utynbsuaxp4ge",
    "code": "D56G76HS",
    "status": "pending",
    "channel": "web",
    "buyerUserId": "usr_ryrct9tqlgr0exok",
    "buyerEmail": "participante@catraca.test",
    "priceCents": 10000,
    "checkedInAt": null,
    "createdAt": "2026-12-19T17:54:29.529Z"
  }
}
{
  "ok": true,
  "ticket": {
    "id": "tkt_jergmn31gf522dln",
    "eventId": "evt_er6utynbsuaxp4ge",
    "code": "JR7GR3EM",
    "status": "pending",
    "channel": "partner",
    "buyerUserId": null,
    "buyerEmail": "cliente@parceiro.test",
    "priceCents": 10000,
    "checkedInAt": null,
    "createdAt": "2026-12-19T17:54:29.983Z"
  }
}
web|usr_ryrct9tqlgr0exok|participante@catraca.test|participant
partner|||
usuário da seed usr_ryrct9tqlgr0exok
usuário inexistente 1 Usuário não encontrado: ninguem@x.test
 2
```

### C12
```text
rascunho evt_cp3dmxx9qkzfw53x -> {"ok":false,"reason":"event_not_available"}
OK    rascunho
inexistente evt_aaaaaaaaaaaaaaaa -> {"ok":false,"reason":"event_not_available"}
OK    inexistente
id malformado x' or 1=1 -> {"ok":false,"reason":"event_not_available"}
OK    id malformado
cancelado evt_8mm83k9jh0ncphv9 -> {"ok":false,"reason":"event_not_available"}
OK    cancelado
publicado evt_gcxcfkvdsqe9aqf1 -> {"ok":true,"status":"pending"}
OK    publicado
linhas 0 0 1
rascunho com cancelled_at {"ok":false,"reason":"event_not_available"}
```

### C13
Duas vagas ocupadas. A tentativa com lotação 1 também mudava o preço para 77,00, para provar que nada é gravado.
```text
lotação 1 -> 422 <p class="error" role="alert">A lotação não pode ser menor que as vagas já ocupadas.</p> | banco: evt_zimugh2yb7y3llb7|usr_wl5pk4yg7kq6l0w3|C13|2027-06-10 23:00:00+00|Bar do Zé|2|10000|2026-12-19 17:54:56.937055+00||2026-12-19 17:54:56.930137+00
OK    
lotação 2 -> 303  | banco: evt_zimugh2yb7y3llb7|usr_wl5pk4yg7kq6l0w3|C13|2027-06-10 23:00:00+00|Bar do Zé|2|10000|2026-12-19 17:54:56.937055+00||2026-12-19 17:54:56.930137+00
OK    
lotação 3 -> 303  | banco: evt_zimugh2yb7y3llb7|usr_wl5pk4yg7kq6l0w3|C13|2027-06-10 23:00:00+00|Bar do Zé|3|10000|2026-12-19 17:54:56.937055+00||2026-12-19 17:54:56.930137+00
OK    
página 200 <h1>C13</h1> <dl> <dt>Data</dt><dd>10/06/2027 20:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>1</dd> </dl> <p><a href="/">Ver todos os eventos</a></p>
vitrine <article> <h2><a href="/eventos/evt_zimugh2yb7y3llb7">C13</a></h2> <dl> <dt>Data</dt><dd>10/06/2027 20:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 100,00</dd> <dt>Vagas disponíveis</dt><dd>1</dd> </dl> </article>
OK    1 vaga
```

### C14
```text
editar 150,00 -> 303
gravados 10000 15000
OK    C14
```

### C15
Contagem de linhas com cada número, ou trecho dele, em `pg_dump` e em `docker compose logs`, depois de todas as compras. O e-mail do parceiro é o controle de que a busca encontra o que existe.
```text
pg_dump exit 0 1917 linhas
logs exit 0 114 linhas
4111222233330001 dump=0 logs=0
4111222233330002 dump=0 logs=0
4111222233330003 dump=0 logs=0
4111222233330004 dump=0 logs=0
4111222233339999 dump=0 logs=0
411122223333 dump=0 logs=0
41112222 dump=0 logs=0
3333000 dump=0 logs=0
controle: cliente@parceiro.test dump=772
logs app:
      6 app-1  | Resposta do gateway para tkt_uhsf5zjz5fkoapb8 não aplicada: canceling statement due to lock timeout
      3 app-1  | Catraca escutando na porta 3000
      2 app-1  | Conexão ociosa com o banco caiu: terminating connection due to administrator command
      1 app-1  | {"level":50,"time":1797703117560,"pid":7,"hostname":"81c46860dce0","reqId":"req-5","err":{"type":"Error","message":"connect ECONNREFUSED 172.25.0.2:5432","stack":"Error: connect ECONNREFUSED 
CREATE TABLE public.payment_requests (
    ticket_id text NOT NULL,
    approved boolean NOT NULL,
    respond_at timestamp with time zone NOT NULL,
    settled_at timestamp with time zone
);
ALTER TABLE public.payment_requests OWNER TO catraca;
```

### C16
`CATRACA_PROJECT=catraca-eval-f03 npm run gates`. A primeira tentativa saiu com 1 porque a CLI do Docker do host caiu ao construir a imagem, antes de qualquer checagem:
```text
 Image catraca-eval-f03-gates-gates Building 
unexpected fault address 0xb9d28cc2
fatal error: fault
[signal 0xc0000005 code=0x1 addr=0xb9d28cc2 pc=0x7ff7a1d87a4f]
(segue a pilha de goroutines da CLI)
Gates: FALHARAM.
```
Segunda tentativa, sem nenhuma mudança, saída 0:
```text
===== Lint (1.2 s) =====
Checked 56 files in 507ms. No fixes applied.
===== Tipos (2.5 s) =====
Sem apontamentos.
===== Testes (10.8 s) =====
✔ AC3: cadastra, sai de fato e entra de novo (2154.289899ms)
✔ AC3: e-mail repetido responde 409, mesmo com outra caixa (234.934751ms)
✔ AC3: cadastros simultâneos do mesmo e-mail criam uma conta só (431.106966ms)
✔ AC3: senha errada e e-mail inexistente respondem 401 com a mesma mensagem (287.13605ms)
✔ AC3: campos inválidos respondem 422 (31.773677ms)
✔ corpo estranho nunca gera 500 (66.196799ms)
✔ AC4: o cadastro ignora o papel informado (330.972809ms)
✔ AC5: a área de organizador só abre para organizador (686.390763ms)
✔ nome com HTML aparece escapado (393.951272ms)
✔ sessão vencida ou inventada não vale, e o banco não guarda o token (116.077666ms)
✔ endereço inexistente responde 404 em HTML genérico (1819.386824ms)
✔ erro inesperado responde 500 sem vazar detalhe (4.799038ms)
✔ a página inicial responde 200 sem cache (82.730348ms)
✔ AC2: migrar e carregar a seed de novo não duplica e restaura as contas (3245.527256ms)
✔ withTransaction grava no sucesso e desfaz no erro (8.19548ms)
✔ a queda da conexão no meio da transação vira erro, sem derrubar o processo (14.396489ms)
✔ ids têm prefixo e formato verificável (3.302166ms)
✔ a configuração tem padrões e rejeita valor inválido (0.61638ms)
✔ AC1: entrada válida é aparada e convertida (58.442803ms)
✔ AC1: preço em reais (28.390398ms)
✔ AC1: lotação é inteiro de 1 a 1.000.000 (29.524984ms)
✔ AC1: data existe no calendário, em UTC−03:00, e está no futuro (1.527496ms)
✔ AC1: nome e local não vazios, até 200 caracteres (1.424171ms)
✔ corpo ausente aponta todos os campos (0.653221ms)
✔ dinheiro e data têm um formato só (3.595076ms)
✔ AC1: o evento nasce rascunho com os dados informados (1139.904292ms)
✔ AC3: só o publicado e não cancelado está à venda, por data (53.013ms)
✔ AC4: publicado continua editável, e publicar de novo não muda nada (67.044258ms)
✔ AC5: cancelado rejeita editar e publicar, tenha sido publicado ou não (77.328018ms)
✔ AC5: edição e publicação esperam a trava e enxergam o cancelamento (229.483278ms)
✔ X-01-02: outro organizador não encontra nem altera o evento (83.838359ms)
✔ id inexistente ou malformado não encontra nada (68.102031ms)
✔ a última data do campo vai e volta do banco (4.531434ms)
✔ AC4: o final do cartão decide a resposta e a faixa de tempo (2.377841ms)
✔ AC1: o código tem 8 caracteres sem ambiguidade e não se repete à toa (246.934444ms)
✔ os rótulos dos status seguem o vocabulário do PRD (13.235921ms)
✔ html escapa toda interpolação (3.642181ms)
✔ html aceita trechos aninhados, listas, raw e valores vazios (5.860312ms)
✔ AC1 e AC4: criar leva à página de gestão própria, em rascunho (2649.520378ms)
✔ AC1: criação inválida responde 422, mantém o digitado e não grava (178.621326ms)
✔ AC2: edição inválida responde 422, mantém o digitado e os dados (222.200407ms)
✔ AC4: o dono publica e continua editando (79.162569ms)
✔ AC5: cancelado fica só para leitura e responde 409 a editar e publicar (46.448063ms)
✔ X-01-02: o evento de A não existe para B, nem por endereço direto (92.992476ms)
✔ X-01-02: participante recebe 403 e visitante vai para o login (130.134962ms)
✔ id inexistente ou malformado responde 404 (115.088185ms)
✔ nome e local com HTML aparecem escapados na gestão e na lista (26.758954ms)
✔ AC1: a compra cria um ingresso pendente, com código e preço, sem esperar o gateway (1434.756958ms)
✔ AC1: código repetido é sorteado de novo, na mesma transação (74.29489ms)
✔ AC2: pendentes e confirmados ocupam vaga, os outros status não (85.844875ms)
✔ AC2: as vagas disponíveis nunca são negativas e somem no cancelamento (1.059254ms)
✔ AC3: 30 compras simultâneas em lotação 5 dão 5 vendas, em 12 eventos novos (2638.587551ms)
✔ AC3: a compra em um evento não espera a trava de outro (30.325464ms)
✔ AC5: cartão sem exatamente 16 dígitos é rejeitado antes de tudo (4.587295ms)
✔ AC5: o número do cartão não é gravado em lugar nenhum (11.059743ms)
✔ X-01-03: a compra web pertence ao usuário e a de parceiro não tem usuário (29.775135ms)
✔ X-02-03a: só evento publicado e não cancelado vende (16.200485ms)
✔ consulta de ingresso inexistente ou com id malformado devolve null (1.337381ms)
✔ o banco recusa canal sem o usuário certo e check-in fora de confirmado ou estornado (12.284648ms)
✔ X-02-03b: lotação menor que as vagas ocupadas responde 422 e não grava (2094.117424ms)
✔ X-02-03b: as vagas da vitrine caem na compra e voltam na recusa (149.734056ms)
✔ X-02-03b: a edição espera a trava e conta a compra que veio antes (257.576996ms)
✔ X-02-03b: reduzir a lotação durante as compras nunca deixa ocupadas > lotação (1554.953497ms)
✔ X-02-03c: o preço novo vale só para as compras seguintes (164.799415ms)
✔ AC4: aprovação confirma, e recusa libera a vaga (1073.821008ms)
✔ AC4: a resposta que ainda não venceu não é aplicada (19.566893ms)
✔ AC6: a resposta não altera ingresso que já saiu de pendente (156.263482ms)
✔ AC6: execuções concorrentes liquidam cada resposta uma única vez (312.745797ms)
✔ AC6: a resposta espera a trava do evento e enxerga o que ela gravou (34.424943ms)
✔ a resposta com erro não prende as outras, nem do mesmo evento (166.048237ms)
✔ um evento travado não prende as respostas dos outros (565.410925ms)
✔ compras e respostas disputando os mesmos eventos não dão deadlock nem excesso (186.612384ms)
✔ AC6: o laço aplica o que já estava na fila e sobrevive a erro do banco (1179.919917ms)
✔ AC3 e AC5: o evento só aparece entre a publicação e o cancelamento (1165.472955ms)
✔ AC3: a vitrine ordena por data (26.742737ms)
✔ página de evento inexistente ou malformada responde 404 (4.208218ms)
✔ nome e local com HTML aparecem escapados (17.318682ms)
✔ X-01-03: buy e show trazem o ingresso, com e sem usuário (1496.758335ms)
✔ AC3: duas rajadas de 30 em processos diferentes dão 5 vendas no total (1872.437036ms)
✔ uso errado sai com código 1 (889.638132ms)
ℹ tests 80
ℹ suites 0
ℹ pass 80
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 10637.940316
===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes
Gates: passaram.
```

## Tentativas extras

### Evento travado por 8 s
Uma sessão `psql` segurou `FOR UPDATE` em um evento com resposta a vencer. O outro evento não atrasou, e o travado foi liquidado ao soltar. A aplicação registrou 6 vezes `não aplicada: canceling statement due to lock timeout`, como esperado.
```text
travado tkt_uhsf5zjz5fkoapb8|confirmed|t|8.74 | livre tkt_xk5vuz30qlbslzeb|confirmed|t|2.86
```

### Lotação reduzida durante as compras
```text
rodada 1 {"accepted":5,"sold_out":25} edições {"303":15} lotação final 5 ocupadas 5
OK    
rodada 2 {"accepted":5,"sold_out":25} edições {"303":15} lotação final 5 ocupadas 5
OK    
rodada 3 {"accepted":5,"sold_out":25} edições {"303":17} lotação final 5 ocupadas 5
OK
```

### Lotação 50 com dois processos, 400 vendas em rajada e 10.000 recusas
```text
[{"accepted":30,"sold_out":30},{"accepted":20,"sold_out":40}] linhas 50
400: {"accepted":400} 1473 ms
n|pendentes|min|média|max (s) 400|0|2.09|3.39|4.59
40 vendidos e 10.000 tentativas recusadas por cima: [[{"sold_out":5000},"19466 ms",""],[{"sold_out":5000},"19479 ms",""]] n|pend|min|média|max 40|0|2.26|3.80|5.03
```

### Repetição da pressão
```text
1 processo(s) x 30: [{"sold_out":30}] 502 ms -> 40|0|2.06|3.08|4.35|0
1 processo(s) x 1000: [{"sold_out":1000}] 2131 ms -> 40|0|2.10|3.27|4.38|0
1 processo(s) x 3000: [{"sold_out":3000}] 4742 ms -> 40|0|2.24|3.28|4.50|0
2 processo(s) x 3000: [{"sold_out":3000},{"sold_out":3000}] 10118 ms -> 40|0|2.16|3.41|4.69|0
2 processo(s) x 3000: [{"sold_out":3000},{"sold_out":3000}] 12728 ms -> 40|0|2.19|3.45|4.66|0
```

### Aplicação morta com SIGKILL
```text
app morta, 6 s: pending|2
após subir: confirmed|1 declined|1
OK
```

### Reinício do banco
A aplicação não caiu, e os pendentes foram liquidados.
```text
restart db 0
confirmed|1 declined|1 | app running 2026-12-19T17:58:33.835490228Z
```

### Códigos e invariantes sobre todos os dados da avaliação
```text
ingressos|códigos distintos|fora do formato: 773|773|0
eventos com ocupadas > lotação: 0
pedidos vencidos e não liquidados: 0
```

## Defeitos
Nenhum defeito bloqueante.

**Observação (não bloqueante): a folga até os 5 s se esgota sob carga extrema.** Com dois processos fazendo 10.000 tentativas de compra em cerca de 19 s no mesmo evento, o maior dos 40 tempos foi de 5,03 s entre a compra e a confirmação, 30 ms além da faixa. A resposta simulada vence em até 4,3 s; o resto foi espera na fila da trava do evento. Não se repetiu em 5 novas rodadas (máximo de 4,69 s com 6.000 tentativas) e não aparece na carga dos critérios (30 compras simultâneas, máximo de 4,35 s). Para reproduzir: `burst <evento de lotação 40> 4111222233330001 40` e, em seguida, dois `burst` de 5000 em paralelo no mesmo evento.

## Encerramento
`npm run reset` com o mesmo projeto e porta: nenhum contêiner nem volume `catraca-eval-f03` restou.
