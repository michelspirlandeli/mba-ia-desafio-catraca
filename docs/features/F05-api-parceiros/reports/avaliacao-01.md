# F05: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F05. API de parceiros |
| Data e hora | 2026-12-19 15:31:59 -0300 |
| Commit avaliado | `e04e08ce84c957bdc9bfcba56b31ef6c87ef429d` |
| Branch | `feat/f05-api-parceiros` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. Execução na worktree da branch, com `CATRACA_PROJECT=catraca-eval-f05` e `CATRACA_PORT=3205` |
| Host | Windows 11, Git Bash, Node v20.20.1, Docker 29.7.2 |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE=1`, lido no contêiner) |

A árvore estava limpa antes e depois dos testes (`git status --short` sem saída).

## Veredito: APROVADA

Os 13 itens do contrato passaram. As tentativas extras não encontraram violação de F05-AC1 a AC5, X-01-05, X-02-05 nem X-03-05.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | 24 requisições (sem chave, errada, vazia e com sufixo; `POST` com corpo válido, quebrado, ausente e XML): sempre 401 `unauthorized` |
| C02 | Passou | 200 com `[]` logo após `npm run up`, com a chave padrão e nenhuma variável de configuração definida além de projeto e porta |
| C03 | Passou | Rascunho fora da lista e 404; publicado na lista com os cinco campos iguais ao cadastro |
| C04 | Passou | 202 em 11 ms, com `ticketId`, `code` e `status: "pending"` |
| C05 | Passou | `pending` logo depois; `confirmed` na leitura feita 5,7 s após a compra; `checkedIn: false` |
| C06 | Passou | Ingresso `web` com os mesmos cinco campos |
| C07 | Passou | Todos os corpos inválidos dão 422 `invalid_request`; nenhum ingresso criado |
| C08 | Passou | 422 com corpo inválido; 404 `event_not_available` em inexistente, malformado e cancelado |
| C09 | Passou | 409 `sold_out` com corpo válido; 422 com inválido |
| C10 | Passou | 404 `ticket_not_found` em inexistente e malformado |
| C11 | Passou | 2, 1 e 2 vagas; `declined` na leitura feita 57 s após a compra |
| C12 | Passou | 5 eventos novos: sempre 5 × 202 e 25 × 409, com 5 linhas no banco |
| C13 | Passou | Saída 0: tipos, lint e 95 testes |

## Evidências

### Método
Scripts bash no host, com `curl`. Os eventos foram criados e publicados pelos formulários da interface, com a sessão do Organizador A (`organizador.a@catraca.test`). As compras enviam `{"buyerEmail":"c@parceiro.test","cardNumber":"411122223333<final>"}`, salvo indicação. O banco foi alterado por `psql` só para marcar `cancelled_at` (C08) e, em X2, `checked_in_at` e os status `refunded` e `cancelled`, que dependem de features ainda não integradas.

As linhas têm a forma `rótulo => status corpo`. A saída foi transcrita dos arquivos gravados; do texto só foi retirado `[application/json; charset=utf-8]`, presente em todas as linhas em que aparecia o tipo, exceto onde outro tipo está mostrado. Nas linhas de compra, o número após o status é o tempo total do `curl`.

Comando típico:

```bash
curl -s -w ' %{http_code} %{time_total}s' -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' \
  -d '{"buyerEmail":"c@parceiro.test","cardNumber":"4111222233330001"}' \
  $API/api/partner/events/<eventId>/purchases
```

### Ambiente e C02
`CATRACA_PROJECT=catraca-eval-f05 CATRACA_PORT=3205 npm run up`, seguido da listagem. Nenhum comando do Docker precisou de repetição na avaliação. Os cabeçalhos `Connection` e `Keep-Alive` foram omitidos.

```text
 Container catraca-eval-f05-db-1 Healthy 
 Container catraca-eval-f05-app-1 Healthy 
Catraca no ar: http://localhost:3205
real	0m11.478s
user	0m0.152s
sys	0m0.244s

$ curl -s -i -H 'X-Api-Key: catraca-parceiro-dev-key' http://localhost:3205/api/partner/events
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
content-length: 2
Date: Sat, 19 Dec 2026 18:26:43 GMT

[]
```

### C01
`prefixo` é a chave certa com um `x` no fim.

```text
SEM GET /events => 401 {"error":"unauthorized"}
SEM GET /tickets/tkt_x => 401 {"error":"unauthorized"}
SEM POST corpo valido, evento inexistente => 401 {"error":"unauthorized"}
SEM POST json quebrado => 401 {"error":"unauthorized"}
SEM POST sem corpo => 401 {"error":"unauthorized"}
SEM POST xml => 401 {"error":"unauthorized"}
errada GET /events => 401 {"error":"unauthorized"}
errada GET /tickets/tkt_x => 401 {"error":"unauthorized"}
errada POST corpo valido, evento inexistente => 401 {"error":"unauthorized"}
errada POST json quebrado => 401 {"error":"unauthorized"}
errada POST sem corpo => 401 {"error":"unauthorized"}
errada POST xml => 401 {"error":"unauthorized"}
vazia GET /events => 401 {"error":"unauthorized"}
vazia GET /tickets/tkt_x => 401 {"error":"unauthorized"}
vazia POST corpo valido, evento inexistente => 401 {"error":"unauthorized"}
vazia POST json quebrado => 401 {"error":"unauthorized"}
vazia POST sem corpo => 401 {"error":"unauthorized"}
vazia POST xml => 401 {"error":"unauthorized"}
prefixo GET /events => 401 {"error":"unauthorized"}
prefixo GET /tickets/tkt_x => 401 {"error":"unauthorized"}
prefixo POST corpo valido, evento inexistente => 401 {"error":"unauthorized"}
prefixo POST json quebrado => 401 {"error":"unauthorized"}
prefixo POST sem corpo => 401 {"error":"unauthorized"}
prefixo POST xml => 401 {"error":"unauthorized"}
```

### C03
O evento foi cadastrado com lotação 7, preço `123,45` e início `2027-01-15T00:30`.

```text
E1=evt_w6io88ba4gbjrrs1 (lotacao 7, 123,45, 2027-01-15T00:30)
GET /events => 200 []
compra em rascunho: {"error":"event_not_available"} 404 0.015007s
publicar 303
GET /events => 200 [{"id":"evt_w6io88ba4gbjrrs1","name":"Sarau de Verão & \"Çá\" <b>","startsAt":"2027-01-15T00:30:00-03:00","priceCents":12345,"availableSeats":7}]
```

### C04 e C05
A última linha é a do banco.

```text
{"ticketId":"tkt_v0mi8d9woxgkp0c7","code":"HYQB4EBW","status":"pending"} 202 0.011254s
GET /tickets/tkt_v0mi8d9woxgkp0c7 => 200 {"ticketId":"tkt_v0mi8d9woxgkp0c7","code":"HYQB4EBW","eventId":"evt_i29yavw6f5f2n0bm","status":"pending","checkedIn":false}
apos 5688 ms
GET /tickets/tkt_v0mi8d9woxgkp0c7 => 200 {"ticketId":"tkt_v0mi8d9woxgkp0c7","code":"HYQB4EBW","eventId":"evt_i29yavw6f5f2n0bm","status":"confirmed","checkedIn":false}
HYQB4EBW|confirmed|partner|t|c@parceiro.test|10000
```

### C06
`docker compose … exec -T app node src/cli/tickets.ts buy <eventId> 4111222233330001 --user participante@catraca.test`; as duas consultas têm 5 s entre si.

```text
{
  "ok": true,
  "ticket": {
    "id": "tkt_c2iox61l8efqoxj7",
    "eventId": "evt_i29yavw6f5f2n0bm",
    "code": "2Y5JSUCN",
    "status": "pending",
    "channel": "web",
    "buyerUserId": "usr_i7f5xa0i344cmfxh",
    "buyerEmail": "participante@catraca.test",
    "priceCents": 10000,
    "checkedInAt": null,
    "createdAt": "2026-12-19T18:27:29.915Z"
  }
}
GET /tickets/tkt_c2iox61l8efqoxj7 => 200 {"ticketId":"tkt_c2iox61l8efqoxj7","code":"2Y5JSUCN","eventId":"evt_i29yavw6f5f2n0bm","status":"pending","checkedIn":false}
GET /tickets/tkt_c2iox61l8efqoxj7 => 200 {"ticketId":"tkt_c2iox61l8efqoxj7","code":"2Y5JSUCN","eventId":"evt_i29yavw6f5f2n0bm","status":"confirmed","checkedIn":false}
```

### C07
Feito em evento publicado com vagas. As linhas `extra` vão além do contrato.

```text
vazio (com Content-Type) => 422 {"error":"invalid_request"}
vazio (sem nada) => 422 {"error":"invalid_request"}
objeto vazio => 422 {"error":"invalid_request"}
JSON quebrado => 422 {"error":"invalid_request"}
sem buyerEmail => 422 {"error":"invalid_request"}
sem cardNumber => 422 {"error":"invalid_request"}
e-mail abc => 422 {"error":"invalid_request"}
cartao 123 => 422 {"error":"invalid_request"}
cartao numerico => 422 {"error":"invalid_request"}
null => 422 {"error":"invalid_request"}
[] => 422 {"error":"invalid_request"}
sem Content-Type => 422 {"error":"invalid_request"}
extra: form-urlencoded => 422 {"error":"invalid_request"}
extra: text/plain => 422 {"error":"invalid_request"}
extra: 17 digitos => 422 {"error":"invalid_request"}
extra: cartao com \n => 422 {"error":"invalid_request"}
extra: email vazio => 422 {"error":"invalid_request"}
extra: email null => 422 {"error":"invalid_request"}
extra: email com NUL => 422 {"error":"invalid_request"}
extra: __proto__ => 422 {"error":"invalid_request"}
extra: string => 422 {"error":"invalid_request"}
extra: numero => 422 {"error":"invalid_request"}
ingressos antes/depois: 2/2
```

### C08
O `UPDATE 1` marca `cancelled_at` no evento `evt_c97ycs8fatt6ujq4`. O último id é uma sequência de 3.000 letras, cortada na impressão.

```text
UPDATE 1
invalido em inexistente => 422 {"error":"invalid_request"}
compra valida em evt_0000000000000000: {"error":"event_not_available"} 404 0.007181s
compra valida em abc: {"error":"event_not_available"} 404 0.004976s
compra valida em evt_c97ycs8fatt6ujq4: {"error":"event_not_available"} 404 0.009643s
compra valida em %zz: {"error":"event_not_available"} 404 0.005581s
compra valida em evt_%00: {"error":"event_not_available"} 404 0.004931s
compra valida em aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: {"error":"event_not_available"} 404 0.004741s
invalido em cancelado => 422 {"error":"invalid_request"}
invalido em rascunho/malformado => 422 {"error":"invalid_request"}
cancelado na listagem: 0
```

### C09
Lotação 1, ocupada por um pendente do cartão 0003.

```text
1a {"ticketId":"tkt_jkm8vedla4v51nqi","code":"W62YBMR9","status":"pending"} 202 0.012035s
2a {"error":"sold_out"} 409 0.009257s
esgotado, invalido => 422 {"error":"invalid_request"}
{"id":"evt_r29q5bgf4q9rnwr2","name":"Esgotado","startsAt":"2027-03-10T20:00:00-03:00","priceCents":10000,"availableSeats":0}
```

### C10
```text
GET /tickets/tkt_0000000000000000 => 404 {"error":"ticket_not_found"}
GET /tickets/abc => 404 {"error":"ticket_not_found"}
GET /tickets/%zz => 404 {"error":"ticket_not_found"}
GET /tickets/TKT_0000000000000000 => 404 {"error":"ticket_not_found"}
GET /tickets/evt_i29yavw6f5f2n0bm => 404 {"error":"ticket_not_found"}
GET /tickets/tkt_%27or1 => 404 {"error":"ticket_not_found"}
```

### C11
```text
antes: {"id":"evt_2xpph05k9g5zp01b","name":"C11","startsAt":"2027-03-10T20:00:00-03:00","priceCents":10000,"availableSeats":2}
15:27:50.787 {"ticketId":"tkt_wj9cskezfwt527rh","code":"ASCWW7UQ","status":"pending"} 202 0.009451s
durante: {"id":"evt_2xpph05k9g5zp01b","name":"C11","startsAt":"2027-03-10T20:00:00-03:00","priceCents":10000,"availableSeats":1}
```

Depois:

```text
15:28:47.290 (compra as 15:27:50)
GET /tickets/tkt_wj9cskezfwt527rh => 200 {"ticketId":"tkt_wj9cskezfwt527rh","code":"ASCWW7UQ","eventId":"evt_2xpph05k9g5zp01b","status":"declined","checkedIn":false}
"availableSeats":2
```

### C12
```bash
seq 30 | xargs -P 30 -I{} curl -s -m 30 -o /dev/null -w '%{http_code}\n' -H "X-Api-Key: $KEY" \
  -H 'Content-Type: application/json' -d @body.json $API/api/partner/events/<eventId>/purchases | sort | uniq -c
```

```text
evt_szlw6hgcq277bdem: 5 202 25 409 | linhas 5 | "availableSeats":0
evt_3olrafh9agxwgmz0: 5 202 25 409 | linhas 5 | "availableSeats":0
evt_lmht50fmak0icsww: 5 202 25 409 | linhas 5 | "availableSeats":0
evt_q49z1dfm2zlix9z3: 5 202 25 409 | linhas 5 | "availableSeats":0
evt_yo8aka5p7hk6bxwz: 5 202 25 409 | linhas 5 | "availableSeats":0
corpos dos 409/202, evento novo:
     25 {"error":"sold_out"} 409
      5 {"ticketId":"ID","code":"COD","status":"pending"} 202
```

### C13
`CATRACA_PROJECT=catraca-eval-f05 CATRACA_PORT=3205 npm run gates`, depois de derrubar o ambiente. Passou na primeira tentativa; abaixo, as linhas de resumo.

```text
===== Lint (1.1 s) =====
===== Tipos (2.0 s) =====
===== Testes (10.4 s) =====
ℹ tests 95
ℹ pass 95
ℹ fail 0
ℹ skipped 0
===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes
Gates: passaram.
saída 0
```

## Tentativas extras

**X1. Rajada da API junto com outra de 30 pela CLI (outro processo), no mesmo evento de lotação 5.** 4 + 1 vendas, 5 linhas: sem venda acima da lotação.

```text
4 202 26 409
{
  "sold_out": 29,
  "accepted": 1
}
5
"availableSeats":0
```

**X2. `checkedIn` e os demais status.** Na ordem: check-in marcado, estornado, recusado (0002, com as vagas antes e depois) e cancelado.

```text
UPDATE 1
GET /tickets/tkt_v0mi8d9woxgkp0c7 => 200 {"ticketId":"tkt_v0mi8d9woxgkp0c7","code":"HYQB4EBW","eventId":"evt_i29yavw6f5f2n0bm","status":"confirmed","checkedIn":true}
UPDATE 1
GET /tickets/tkt_v0mi8d9woxgkp0c7 => 200 {"ticketId":"tkt_v0mi8d9woxgkp0c7","code":"HYQB4EBW","eventId":"evt_i29yavw6f5f2n0bm","status":"refunded","checkedIn":true}
GET /tickets/tkt_je8zl3lxsiiu5vap => 200 {"ticketId":"tkt_je8zl3lxsiiu5vap","code":"788H9BQC","eventId":"evt_i29yavw6f5f2n0bm","status":"declined","checkedIn":false}
0002: "availableSeats":8 -> "availableSeats":9
UPDATE 1
GET /tickets/tkt_m5vct4x9r8ktv9e8 => 200 {"ticketId":"tkt_m5vct4x9r8ktv9e8","code":"7CFY2F62","eventId":"evt_i29yavw6f5f2n0bm","status":"cancelled","checkedIn":false}
```

**X3. Edição pela gestão.** Nome, data (29 de fevereiro, 23h59), preço e lotação novos aparecem na listagem.

```text
editar 303
{"id":"evt_2xpph05k9g5zp01b","name":"Novo nome é","startsAt":"2028-02-29T23:59:00-03:00","priceCents":123456,"availableSeats":12}
```

**X4. Contorno da chave e rotas desconhecidas.** Nenhuma forma passou. `//api/partner/events` está fora do prefixo e cai no 404 HTML da aplicação (página omitida aqui), sem expor dados.

```text
chave na query => 401 {"error":"unauthorized"}
Bearer => 401 {"error":"unauthorized"}
chave duplicada => 401 {"error":"unauthorized"}
chave maiuscula => 401 {"error":"unauthorized"}
prefixo codificado sem chave => 401 {"error":"unauthorized"}
barra dupla sem chave => 404 [text/html; charset=utf-8] (página "Página não encontrada")
HEAD sem chave => 401 HTTP/1.1 401 Unauthorized
content-type: application/json; charset=utf-8
content-length: 24
Date: Sat, 19 Dec 2026 18:29:00 GMT
Connection: keep-alive
Keep-Alive: timeout=72
OPTIONS sem chave => 401 {"error":"unauthorized"}
rota desconhecida sem chave => 401 {"error":"unauthorized"}
rota desconhecida com chave => 404 {"error":"not_found"}
DELETE com chave => 404 {"error":"not_found"}
prefixo puro sem chave => 401 {"error":"unauthorized"}
sem chave, id %zz => 401 {"error":"unauthorized"}
cookie de organizador, sem chave => 401 {"error":"unauthorized"}
cookie invalido, com chave => 404 {"error":"ticket_not_found"}
```

**X5. Corpos válidos incomuns.** Campos extras não alteram preço nem status.

```text
charset => 202 {"ticketId":"tkt_t9jv6z160kunqm9o","code":"GVRMVK5W","status":"pending"}
tipo maiusculo => 202 {"ticketId":"tkt_xantiy13udvc4xk9","code":"HAS42RTW","status":"pending"}
campo extra => 202 {"ticketId":"tkt_qs2e1q1sovx20igd","code":"P7M4RE8P","status":"pending"}
chunked => 202 {"ticketId":"tkt_57l3w6n2qtmcys69","code":"SYNTQXBC","status":"pending"}
email com espacos => 422 {"error":"invalid_request"}
cartao com espacos => 422 {"error":"invalid_request"}
final nao listado => 202 {"ticketId":"tkt_l76m5lxl9a8sho3f","code":"9A6STQTX","status":"pending"}
a+b@parceiro.test|10000|pending
c@parceiro.test|10000|pending
c@parceiro.test|10000|confirmed
a@b.test|10000|pending
c@parceiro.test|10000|confirmed
```

**X6. Corpo grande, pelo host e por dentro do contêiner.** Mesmo resultado nos dois caminhos, sem travar. O limite é o do Fastify (1 MiB).

```text
host, 500 KB => 202 {"ticketId":"tkt_k6qhgmvp6kvzn84k","code":"Y38H3ABN","status":"pending"}
host, 1,2 MB => 422 {"error":"invalid_request"}
host, 1,2 MB sem chave => 401 {"error":"unauthorized"}
conteiner 500000 com chave 202 {"ticketId":"tkt_p4e19u7s4ab2cv7j","code":"D5WMSWEK","status":"pending"} 130ms
conteiner 1200000 com chave 422 {"error":"invalid_request"} 22ms
conteiner 1200000 sem chave 401 {"error":"unauthorized"} 31ms
conteiner 20000000 com chave 422 {"error":"invalid_request"} 226ms
```

**X7. Número do cartão.** Ocorrências de `411122223333` nos logs de `app` e `db` e no `pg_dump` completo, seguidas do log inteiro da aplicação.

```text
0
0
app-1  | Catraca escutando na porta 3000
```

**X8. Mais 15 rajadas de 30 em eventos novos de lotação 5.** A saída conta as rodadas com o mesmo resultado.

```text
     15 5 202 25 409
```

**X9. Listagem em laço durante edições de lotação e compras simultâneas.** Nunca negativa. A saída conta os valores lidos.

```text
     14 "availableSeats":0}
      4 "availableSeats":1}
      4 "availableSeats":2}
      4 "availableSeats":3}
     12 "availableSeats":5}
```

**X10. Banco parado e religado.** Erros em JSON e sem detalhe; a ordem 401 e 422 se mantém; a API volta sozinha. O log mostra só as três últimas linhas, sem as pilhas.

```text
 Container catraca-eval-f05-db-1 Stopped 
listagem => 500 {"error":"internal_error"}
sem chave => 401 {"error":"unauthorized"}
{"error":"internal_error"} 500 7.348452s
GET /tickets/tkt_0000000000000000 => 500 {"error":"internal_error"}
invalido => 422 {"error":"invalid_request"}
 Container catraca-eval-f05-db-1 Started 
GET /tickets/tkt_0000000000000000 => 404 {"error":"ticket_not_found"}
catraca-eval-f05-app-1 Up 4 minutes (healthy)
catraca-eval-f05-db-1 Up 6 seconds (healthy)
app-1  | Conexão ociosa com o banco caiu: terminating connection due to administrator command
app-1  | Conexão ociosa com o banco caiu: terminating connection due to administrator command
app-1  | Gateway sem acesso ao banco: connect ECONNREFUSED 172.25.0.2:5432
```

## Defeitos

Nenhum defeito encontrado.

Observação não bloqueante: e-mail com espaços nas pontas (`" a@b.test "`) responde 422, enquanto o cadastro da interface remove os espaços antes de validar. O contrato e o PRD não tratam do caso.

## Encerramento
`npm run reset` removeu os contêineres, a rede e o volume de `catraca-eval-f05` (saída 0). No início da avaliação, um `npm run gates` foi disparado por engano sem `CATRACA_PROJECT` e interrompido em seguida; a conferência por `docker ps`, `docker network ls` e `docker volume ls` não mostrou nenhum recurso criado por ele.
