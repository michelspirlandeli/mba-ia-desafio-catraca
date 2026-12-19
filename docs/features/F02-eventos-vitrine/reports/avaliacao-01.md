# F02: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F02. Eventos e vitrine |
| Data e hora | 2026-12-19 14:41:00 -0300 |
| Commit avaliado | `7414a4d0edf1045bf432ab9aa6022c9711e5efff` |
| Branch | `feat/f02-eventos` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. Execução no próprio checkout, com `CATRACA_PROJECT=catraca-eval-f02` e `CATRACA_PORT=3202` |
| Host | Windows 11, Git Bash, Node v20.20.1, Docker 29.7.2 |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE=1` no contêiner) |

A árvore estava limpa antes e depois dos testes (`git status --short` sem saída).

## Veredito: APROVADA

Os 12 itens do contrato passaram, e as tentativas extras não violaram nenhum critério de F02-AC1 a F02-AC5 nem X-01-02. Há uma observação não bloqueante: um nome formado só por caractere invisível é aceito.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | 303 para `/organizador/eventos/evt_…`; rascunho; `price_cents` 10000 e 21:00 em UTC−03:00 no banco |
| C02 | Passou | 422 com mensagem nos 12 erros do contrato e em mais 6 variações; a contagem de eventos ficou em 1 |
| C03 | Passou | As mesmas 18 entradas em `/editar`: 422 em todas; linha do banco idêntica |
| C04 | Passou | Vitrine vazia e 404 sem nome do evento |
| C05 | Passou | Vitrine com nome, data, local, preço e link; página 200 |
| C06 | Passou | 303; gestão com nome, preço e lotação novos; vitrine com nome e preço novos (ela não exibe lotação, conforme a spec) |
| C07 | Passou | Lista de B sem o evento; 404 na gestão, em editar e em publicar, sem dados; linhas do banco idênticas. Testado com evento publicado e com rascunho |
| C08 | Passou | Participante 403 e visitante 303 para `/entrar` em todas as rotas, sem dados e sem alteração |
| C09 | Passou | Fora da vitrine; 404; gestão sem formulário; 409 em editar e publicar; linha idêntica. Testado com publicado e com rascunho |
| C10 | Passou | 60 requisições com ids ruins: 404, 400 ou 414, nenhuma 500 |
| C11 | Passou | `&lt;script&gt;…` na vitrine, na página pública, na gestão e na lista |
| C12 | Passou | Saída 0: tipos, lint e 47 testes |

## Evidências

### Ambiente
Comando: `CATRACA_PROJECT=catraca-eval-f02 CATRACA_PORT=3202 npm run up`. As duas primeiras tentativas caíram na CLI do Docker do host: a primeira com a falha do runtime Go, a segunda com uma chamada interna da construção que saiu com 2, atribuída à mesma causa. A terceira funcionou sem nenhuma mudança. As consultas ao banco e os gates não precisaram de repetição.

```text
tentativa 1 exit=1
 Image catraca-eval-f02-app Building 
unexpected fault address 0x1ae2bd2
fatal error: fault
[signal 0xc0000005 code=0x1 addr=0x1ae2bd2 pc=0x7ff7a1d87a4f]
(segue a pilha de goroutines da CLI)

tentativa 2 exit=1
 Image catraca-eval-f02-app Building 
failed to fetch metadata: exit status 2

tentativa 3 exit=0
 Container catraca-eval-f02-db-1 Healthy 
 Container catraca-eval-f02-app-1 Healthy 

Catraca no ar: http://localhost:3202
```

O resumo sha256 de `src/events/*.ts` dentro do contêiner é igual ao do commit avaliado (`b2ddb045…cb56c`).

### Método
Um script Node no host fez as requisições HTTP reais, com as sessões obtidas em `POST /entrar`, formulários `application/x-www-form-urlencoded` e sem seguir redirecionamentos. O banco foi lido por `docker compose -p catraca-eval-f02 exec -T db psql -U catraca -d catraca -At -c …`. "Linha do banco idêntica" compara `select * from events where id=…` antes e depois. As linhas `OK`/`FALHA` são as comparações do script; os corpos mostrados são o conteúdo de `<main>`, com as quebras de linha removidas. O formulário base é o do C01, com um campo trocado por caso.

### C01
```text
POST /organizador/eventos {"name":"Show Alfa","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 303 /organizador/eventos/evt_a46q54u2w3rqmdin
OK    303 para URL própria
banco: evt_a46q54u2w3rqmdin|usr_44kbhhu8g9vnr4mo|Show Alfa|2027-01-19 00:00:00+00|Bar do Zé|2|10000|||2026-12-19 17:39:54.887981+00
OK    10000 centavos, lotação 2, rascunho, 21:00 em UTC-3
GET gestão 200 <h1>Show Alfa</h1> <p><a href="/organizador">Voltar para meus eventos</a></p> <section> <h2>Dados do evento</h2> <dl> <dt>Estado</dt><dd>Rascunho</dd> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Lotação</dt><dd>2</dd> <dt>Preço</dt><dd>R$ 100,00</dd> </dl> </section> <section> <h2>Publicar</h2> <p>Depois de publicado, o evento aparece na vitrine e pode ser vendido.</p> <form method="post" action="/organizador/eventos/evt_a46q54u2w3rqmdin/publicar"> <button type="submit">Publicar evento</button> </form> </section> <section> <h2>Editar</h2> <form class="stack" method="post" action="/organizador/eventos/evt_a46q54u2w3rqmdin/editar"> <label for="name">Nome</label> <input id="name" name="name" value="Show Alfa"> <label for="startsAt">Data e hora de início (horário de Brasília)</label> <input id="startsAt" name="startsAt" type="datetime-local" value="2027-01-18T21:00"> <label for="venue">Local</label> <input id="venue" name="venue" value="Bar do Zé"> <label for="capacity">Lotação</label> <input id="capacity" name="capacity" inputmode="numeric" value="2"> <label for="price">Preço (R$)</label> <input id="price" name="price" inputmode="decimal" value="100,00"> <button type="submit">Salvar alterações</button> </form> </section>
OK    gestão mostra Rascunho
```

### C02
```text
OK    criar, nome vazio -> 422 ["Informe o nome do evento."]
OK    criar, nome só espaços -> 422 ["Informe o nome do evento."]
OK    criar, local vazio -> 422 ["Informe o local do evento."]
OK    criar, local só espaços -> 422 ["Informe o local do evento."]
OK    criar, lotação "0" -> 422 ["Informe um número inteiro maior que zero."]
OK    criar, lotação "-1" -> 422 ["Informe um número inteiro maior que zero."]
OK    criar, lotação "1.5" -> 422 ["Informe um número inteiro maior que zero."]
OK    criar, lotação "abc" -> 422 ["Informe um número inteiro maior que zero."]
OK    criar, lotação "" -> 422 ["Informe um número inteiro maior que zero."]
OK    criar, preço "0" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    criar, preço "-5" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    criar, preço "abc" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    criar, preço "" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    criar, preço "0,00" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    criar, preço "0,001" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    criar, data ontem 2026-12-18T14:39 -> 422 ["A data e hora precisam estar no futuro."]
OK    criar, data vazia -> 422 ["Informe uma data e hora válidas."]
OK    criar, data 2027-02-30T10:00 -> 422 ["Informe uma data e hora válidas."]
OK    eventos antes 1, depois 1
```

### C03
```text
OK    editar, nome vazio -> 422 ["Informe o nome do evento."]
OK    editar, nome só espaços -> 422 ["Informe o nome do evento."]
OK    editar, local vazio -> 422 ["Informe o local do evento."]
OK    editar, local só espaços -> 422 ["Informe o local do evento."]
OK    editar, lotação "0" -> 422 ["Informe um número inteiro maior que zero."]
OK    editar, lotação "-1" -> 422 ["Informe um número inteiro maior que zero."]
OK    editar, lotação "1.5" -> 422 ["Informe um número inteiro maior que zero."]
OK    editar, lotação "abc" -> 422 ["Informe um número inteiro maior que zero."]
OK    editar, lotação "" -> 422 ["Informe um número inteiro maior que zero."]
OK    editar, preço "0" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    editar, preço "-5" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    editar, preço "abc" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    editar, preço "" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    editar, preço "0,00" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    editar, preço "0,001" -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    editar, data ontem 2026-12-18T14:39 -> 422 ["A data e hora precisam estar no futuro."]
OK    editar, data vazia -> 422 ["Informe uma data e hora válidas."]
OK    editar, data 2027-02-30T10:00 -> 422 ["Informe uma data e hora válidas."]
OK    linha do banco idêntica: evt_a46q54u2w3rqmdin|usr_44kbhhu8g9vnr4mo|Show Alfa|2027-01-19 00:00:00+00|Bar do Zé|2|10000|||2026-12-19 17:39:54.887981+00
```

### C04
```text
GET / 200 <h1>Eventos</h1> <p>Nenhum evento à venda no momento.</p>
OK    vitrine sem o rascunho
GET /eventos/evt_a46q54u2w3rqmdin 404 <h1>Página não encontrada</h1> <p>O endereço não existe ou não está disponível.</p>
OK    404 sem nome
OK    dono na página pública do rascunho -> 404
```

### C05
```text
POST publicar 303 /organizador/eventos/evt_a46q54u2w3rqmdin
OK    303 para a gestão
GET / 200 <h1>Eventos</h1> <article> <h2><a href="/eventos/evt_a46q54u2w3rqmdin">Show Alfa</a></h2> <dl> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 100,00</dd> </dl> </article>
OK    vitrine: nome, data, local, preço, link
GET evento 200 <h1>Show Alfa</h1> <dl> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 100,00</dd> </dl> <p><a href="/">Ver todos os eventos</a></p>
OK    página 200 com os dados
OK    republicar -> 303, published_at igual
```

### C06
```text
POST editar 303 /organizador/eventos/evt_a46q54u2w3rqmdin
OK    303
gestão <h1>Show Beta</h1> <p><a href="/organizador">Voltar para meus eventos</a></p> <section> <h2>Dados do evento</h2> <dl> <dt>Estado</dt><dd>Publicado</dd> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Lotação</dt><dd>7</dd> <dt>Preço</dt><dd>R$ 1.234,56</dd> </dl> </section> <section> <h2>Editar</h2> <form class="stack" method="post" action="/organizador/eventos/evt_a46q54u2w3rqmdin/editar"> <label for="name">Nome</label> <input id="name" name="name" value="Show Beta"> <label for="startsAt">Data e hora de início (horário de Brasília)</label> <input id="startsAt" name="startsAt" type="datetime-local" value="2027-01-18T21:00"> <label for="venue">Local</label> <input id="venue" name="venue" value="Bar do Zé"> <label for="capacity">Lotação</label> <input id="capacity" name="capacity" inputmode="numeric" value="7"> <label for="price">Preço (R$)</label> <input id="price" name="price" inputmode="decimal" value="1.234,56"> <button type="submit">Salvar alterações</button> </form> </section>
OK    gestão reflete
vitrine <h1>Eventos</h1> <article> <h2><a href="/eventos/evt_a46q54u2w3rqmdin">Show Beta</a></h2> <dl> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Preço</dt><dd>R$ 1.234,56</dd> </dl> </article>
OK    vitrine reflete
lista de A <h1>Meus eventos</h1> <p><a href="/organizador/eventos/novo">Criar evento</a></p> <ul><li> <a href="/organizador/eventos/evt_a46q54u2w3rqmdin">Show Beta</a>: 18/01/2027 21:00, Publicado </li></ul>
OK    lista de A contém
```

### C07
`evt_a46q…` é o evento publicado e `evt_7tul…` é um rascunho, ambos de A. Cada linha procura no corpo nome, local, preço, data, lotação e id.

```text
OK    B GET /organizador -> 200  vazamentos=[]
OK    B GET /organizador/eventos/evt_a46q54u2w3rqmdin -> 404  vazamentos=[]
OK    B POST /organizador/eventos/evt_a46q54u2w3rqmdin/editar {"name":"INVADIDO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 404  vazamentos=[]
OK    B POST /organizador/eventos/evt_a46q54u2w3rqmdin/editar {"name":""} -> 404  vazamentos=[]
OK    B POST /organizador/eventos/evt_a46q54u2w3rqmdin/publicar -> 404  vazamentos=[]
OK    B GET /organizador -> 200  vazamentos=[]
OK    B GET /organizador/eventos/evt_7tul6ugc557kd7lt -> 404  vazamentos=[]
OK    B POST /organizador/eventos/evt_7tul6ugc557kd7lt/editar {"name":"INVADIDO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 404  vazamentos=[]
OK    B POST /organizador/eventos/evt_7tul6ugc557kd7lt/editar {"name":""} -> 404  vazamentos=[]
OK    B POST /organizador/eventos/evt_7tul6ugc557kd7lt/publicar -> 404  vazamentos=[]
corpo: <h1>Página não encontrada</h1> <p>O endereço não existe ou não está disponível.</p>
OK    linhas do banco idênticas
```

### C08
```text
OK    participante GET /organizador -> 403  vazamentos=[]
OK    participante GET /organizador/eventos/evt_a46q54u2w3rqmdin -> 403  vazamentos=[]
OK    participante POST /organizador/eventos/evt_a46q54u2w3rqmdin/editar {"name":"INVADIDO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 403  vazamentos=[]
OK    participante POST /organizador/eventos/evt_a46q54u2w3rqmdin/editar {"name":""} -> 403  vazamentos=[]
OK    participante POST /organizador/eventos/evt_a46q54u2w3rqmdin/publicar -> 403  vazamentos=[]
OK    participante GET /organizador -> 403  vazamentos=[]
OK    participante GET /organizador/eventos/evt_7tul6ugc557kd7lt -> 403  vazamentos=[]
OK    participante POST /organizador/eventos/evt_7tul6ugc557kd7lt/editar {"name":"INVADIDO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 403  vazamentos=[]
OK    participante POST /organizador/eventos/evt_7tul6ugc557kd7lt/editar {"name":""} -> 403  vazamentos=[]
OK    participante POST /organizador/eventos/evt_7tul6ugc557kd7lt/publicar -> 403  vazamentos=[]
corpo: <h1>Acesso negado</h1> <p>Sua conta não tem acesso a esta área.</p>
OK    linhas do banco idênticas

### C08 visitante
OK    visitante GET /organizador -> 303 /entrar vazamentos=[]
OK    visitante GET /organizador/eventos/evt_a46q54u2w3rqmdin -> 303 /entrar vazamentos=[]
OK    visitante POST /organizador/eventos/evt_a46q54u2w3rqmdin/editar {"name":"INVADIDO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 303 /entrar vazamentos=[]
OK    visitante POST /organizador/eventos/evt_a46q54u2w3rqmdin/editar {"name":""} -> 303 /entrar vazamentos=[]
OK    visitante POST /organizador/eventos/evt_a46q54u2w3rqmdin/publicar -> 303 /entrar vazamentos=[]
OK    visitante GET /organizador -> 303 /entrar vazamentos=[]
OK    visitante GET /organizador/eventos/evt_7tul6ugc557kd7lt -> 303 /entrar vazamentos=[]
OK    visitante POST /organizador/eventos/evt_7tul6ugc557kd7lt/editar {"name":"INVADIDO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 303 /entrar vazamentos=[]
OK    visitante POST /organizador/eventos/evt_7tul6ugc557kd7lt/editar {"name":""} -> 303 /entrar vazamentos=[]
OK    visitante POST /organizador/eventos/evt_7tul6ugc557kd7lt/publicar -> 303 /entrar vazamentos=[]
OK    linhas do banco idênticas
OK    participante GET /organizador/eventos/novo -> 403
OK    participante POST /organizador/eventos -> 403
OK    nenhum evento criado
OK    visitante GET /organizador/eventos/novo -> 303
OK    visitante POST /organizador/eventos -> 303
OK    nenhum evento criado
```

### C09
Cancelamento por `update events set cancelled_at=now() where id in (…)`.

```text
publicado evt_a46q54u2w3rqmdin|usr_44kbhhu8g9vnr4mo|Show Beta|2027-01-19 00:00:00+00|Bar do Zé|7|123456|2026-12-19 17:39:56.769188+00|2026-12-19 17:40:03.09282+00|2026-12-19 17:39:54.887981+00
OK    fora da vitrine
OK    página do evento -> 404
gestão 200 <h1>Show Beta</h1> <p><a href="/organizador">Voltar para meus eventos</a></p> <section> <h2>Dados do evento</h2> <dl> <dt>Estado</dt><dd>Cancelado</dd> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Lotação</dt><dd>7</dd> <dt>Preço</dt><dd>R$ 1.234,56</dd> </dl> </section>
OK    gestão sem formulário
OK    POST /editar {"name":"ALTERADO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 409 Este evento foi cancelado e não pode mais ser alterado.
OK    POST /editar {"name":""} -> 409 Este evento foi cancelado e não pode mais ser alterado.
OK    POST /publicar {} -> 409 Este evento foi cancelado e não pode mais ser alterado.
OK    B publica o cancelado -> 404
OK    linha do banco idêntica
rascunho evt_7tul6ugc557kd7lt|usr_44kbhhu8g9vnr4mo|Rascunho Secreto|2027-01-19 00:00:00+00|Bar do Zé|2|10000||2026-12-19 17:40:03.09282+00|2026-12-19 17:39:57.927781+00
OK    fora da vitrine
OK    página do evento -> 404
gestão 200 <h1>Rascunho Secreto</h1> <p><a href="/organizador">Voltar para meus eventos</a></p> <section> <h2>Dados do evento</h2> <dl> <dt>Estado</dt><dd>Cancelado</dd> <dt>Data</dt><dd>18/01/2027 21:00</dd> <dt>Local</dt><dd>Bar do Zé</dd> <dt>Lotação</dt><dd>2</dd> <dt>Preço</dt><dd>R$ 100,00</dd> </dl> </section>
OK    gestão sem formulário
OK    POST /editar {"name":"ALTERADO","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"} -> 409 Este evento foi cancelado e não pode mais ser alterado.
OK    POST /editar {"name":""} -> 409 Este evento foi cancelado e não pode mais ser alterado.
OK    POST /publicar {} -> 409 Este evento foi cancelado e não pode mais ser alterado.
OK    B publica o cancelado -> 404
OK    linha do banco idêntica
```

### C10
```text
OK    GET /eventos/evt_0000000000000000 -> 404
OK    GET /organizador/eventos/evt_0000000000000000 -> 404
OK    POST /organizador/eventos/evt_0000000000000000/editar -> 404
OK    POST /organizador/eventos/evt_0000000000000000/publicar -> 404
OK    GET /eventos/evt_zzz -> 404
OK    GET /organizador/eventos/evt_zzz -> 404
OK    POST /organizador/eventos/evt_zzz/editar -> 404
OK    POST /organizador/eventos/evt_zzz/publicar -> 404
OK    GET /eventos/abc -> 404
OK    GET /organizador/eventos/abc -> 404
OK    POST /organizador/eventos/abc/editar -> 404
OK    POST /organizador/eventos/abc/publicar -> 404
OK    GET /eventos/1 -> 404
OK    GET /organizador/eventos/1 -> 404
OK    POST /organizador/eventos/1/editar -> 404
OK    POST /organizador/eventos/1/publicar -> 404
OK    GET /eventos/%00 -> 404
OK    GET /organizador/eventos/%00 -> 404
OK    POST /organizador/eventos/%00/editar -> 404
OK    POST /organizador/eventos/%00/publicar -> 404
OK    GET /eventos/evt_a46q54u2w3rqmdin%00 -> 404
OK    GET /organizador/eventos/evt_a46q54u2w3rqmdin%00 -> 404
OK    POST /organizador/eventos/evt_a46q54u2w3rqmdin%00/editar -> 404
OK    POST /organizador/eventos/evt_a46q54u2w3rqmdin%00/publicar -> 404
OK    GET /eventos/%00evt_a46q54u2w3rqmdin -> 404
OK    GET /organizador/eventos/%00evt_a46q54u2w3rqmdin -> 404
OK    POST /organizador/eventos/%00evt_a46q54u2w3rqmdin/editar -> 404
OK    POST /organizador/eventos/%00evt_a46q54u2w3rqmdin/publicar -> 404
OK    GET /eventos/evt_%00 -> 404
OK    GET /organizador/eventos/evt_%00 -> 404
OK    POST /organizador/eventos/evt_%00/editar -> 404
OK    POST /organizador/eventos/evt_%00/publicar -> 404
OK    GET /eventos/%27%20OR%201=1-- -> 404
OK    GET /organizador/eventos/%27%20OR%201=1-- -> 404
OK    POST /organizador/eventos/%27%20OR%201=1--/editar -> 404
OK    POST /organizador/eventos/%27%20OR%201=1--/publicar -> 404
OK    GET /eventos/%zz -> 400
OK    GET /organizador/eventos/%zz -> 400
OK    POST /organizador/eventos/%zz/editar -> 400
OK    POST /organizador/eventos/%zz/publicar -> 400
OK    GET /eventos/%C3%28 -> 400
OK    GET /organizador/eventos/%C3%28 -> 400
OK    POST /organizador/eventos/%C3%28/editar -> 400
OK    POST /organizador/eventos/%C3%28/publicar -> 400
OK    GET /eventos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa -> 414
OK    GET /organizador/eventos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa -> 414
OK    POST /organizador/eventos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa -> 414
OK    POST /organizador/eventos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa -> 414
OK    GET /eventos/EVT_A46Q54U2W3RQMDIN -> 404
OK    GET /organizador/eventos/EVT_A46Q54U2W3RQMDIN -> 404
OK    POST /organizador/eventos/EVT_A46Q54U2W3RQMDIN/editar -> 404
OK    POST /organizador/eventos/EVT_A46Q54U2W3RQMDIN/publicar -> 404
OK    GET /eventos/evt_a46q54u2w3rqmdin%0A -> 404
OK    GET /organizador/eventos/evt_a46q54u2w3rqmdin%0A -> 404
OK    POST /organizador/eventos/evt_a46q54u2w3rqmdin%0A/editar -> 404
OK    POST /organizador/eventos/evt_a46q54u2w3rqmdin%0A/publicar -> 404
OK    GET /eventos/evt_a46q54u2w3rqmdin/ -> 404
OK    GET /organizador/eventos/evt_a46q54u2w3rqmdin/ -> 404
OK    POST /organizador/eventos/evt_a46q54u2w3rqmdin//editar -> 404
OK    POST /organizador/eventos/evt_a46q54u2w3rqmdin//publicar -> 404
```

### C11
```text
/ <h2><a href="/eventos/evt_g5ggebrgy1k7ic0s">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&lt;b&gt;&#39;&amp;amp;</a></h2>
OK    escapado em /
/eventos/evt_g5ggebrgy1k7ic0s <title>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&lt;b&gt;&#39;&amp;amp; | Catraca</title>
OK    escapado em /eventos/evt_g5ggebrgy1k7ic0s
/organizador/eventos/evt_g5ggebrgy1k7ic0s <title>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&lt;b&gt;&#39;&amp;amp; | Catraca</title>
OK    escapado em /organizador/eventos/evt_g5ggebrgy1k7ic0s
/organizador <a href="/organizador/eventos/evt_g5ggebrgy1k7ic0s">&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&lt;b&gt;&#39;&amp;amp;</a>:
OK    escapado em /organizador
OK    422 devolve valores escapados
```

### C12
Comando: `CATRACA_PROJECT=catraca-eval-f02 npm run gates`, uma tentativa, saída 0 e nenhum contêiner restante.

```text
===== Lint (0.1 s) =====
Checked 42 files in 56ms. No fixes applied.

===== Tipos (0.9 s) =====
Sem apontamentos.

===== Testes (3.1 s) =====
✔ AC3: cadastra, sai de fato e entra de novo (1242.359144ms)
✔ AC3: e-mail repetido responde 409, mesmo com outra caixa (52.625662ms)
✔ AC3: cadastros simultâneos do mesmo e-mail criam uma conta só (119.84177ms)
✔ AC3: senha errada e e-mail inexistente respondem 401 com a mesma mensagem (154.585377ms)
✔ AC3: campos inválidos respondem 422 (4.698203ms)
✔ corpo estranho nunca gera 500 (20.505365ms)
✔ AC4: o cadastro ignora o papel informado (79.322866ms)
✔ AC5: a área de organizador só abre para organizador (155.251997ms)
✔ nome com HTML aparece escapado (119.755217ms)
✔ sessão vencida ou inventada não vale, e o banco não guarda o token (69.500981ms)
✔ endereço inexistente responde 404 em HTML genérico (803.719578ms)
✔ erro inesperado responde 500 sem vazar detalhe (5.684146ms)
✔ a página inicial responde 200 sem cache (12.664451ms)
✔ AC2: migrar e carregar a seed de novo não duplica e restaura as contas (1513.292089ms)
✔ withTransaction grava no sucesso e desfaz no erro (5.6308ms)
✔ ids têm prefixo e formato verificável (2.368458ms)
✔ a configuração tem padrões e rejeita valor inválido (0.610527ms)
✔ AC1: entrada válida é aparada e convertida (16.944455ms)
✔ AC1: preço em reais (1.629ms)
✔ AC1: lotação é inteiro de 1 a 1.000.000 (0.532777ms)
✔ AC1: data existe no calendário, em UTC−03:00, e está no futuro (0.342131ms)
✔ AC1: nome e local não vazios, até 200 caracteres (0.341961ms)
✔ corpo ausente aponta todos os campos (0.355008ms)
✔ dinheiro e data têm um formato só (3.851982ms)
✔ AC1: o evento nasce rascunho com os dados informados (786.920628ms)
✔ AC3: só o publicado e não cancelado está à venda, por data (151.379289ms)
✔ AC4: publicado continua editável, e publicar de novo não muda nada (22.883762ms)
✔ AC5: cancelado rejeita editar e publicar, tenha sido publicado ou não (12.037452ms)
✔ AC5: edição e publicação esperam a trava e enxergam o cancelamento (59.737134ms)
✔ X-01-02: outro organizador não encontra nem altera o evento (14.669089ms)
✔ id inexistente ou malformado não encontra nada (13.854965ms)
✔ a última data do campo vai e volta do banco (8.25275ms)
✔ html escapa toda interpolação (1.300512ms)
✔ html aceita trechos aninhados, listas, raw e valores vazios (0.298339ms)
✔ AC1 e AC4: criar leva à página de gestão própria, em rascunho (1151.490891ms)
✔ AC1: criação inválida responde 422, mantém o digitado e não grava (35.630814ms)
✔ AC2: edição inválida responde 422, mantém o digitado e os dados (67.931511ms)
✔ AC4: o dono publica e continua editando (34.429276ms)
✔ AC5: cancelado fica só para leitura e responde 409 a editar e publicar (18.527694ms)
✔ X-01-02: o evento de A não existe para B, nem por endereço direto (35.562425ms)
✔ X-01-02: participante recebe 403 e visitante vai para o login (64.626263ms)
✔ id inexistente ou malformado responde 404 (72.431272ms)
✔ nome e local com HTML aparecem escapados na gestão e na lista (20.820526ms)
✔ AC3 e AC5: o evento só aparece entre a publicação e o cancelamento (1048.266069ms)
✔ AC3: a vitrine ordena por data (31.266632ms)
✔ página de evento inexistente ou malformada responde 404 (7.078198ms)
✔ nome e local com HTML aparecem escapados (16.626387ms)
ℹ tests 47
ℹ suites 0
ℹ pass 47
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2971.326192

===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes
 Container catraca-eval-f02-gates-db-1 Stopping 
 Container catraca-eval-f02-gates-db-1 Stopped 
 Container catraca-eval-f02-gates-db-1 Removing 
 Container catraca-eval-f02-gates-db-1 Removed 
 Network catraca-eval-f02-gates_default Removing 
 Network catraca-eval-f02-gates_default Removed 

Gates: passaram.
```

## Tentativas extras

```text
OK    preço 0,01 -> 303 [] 1|2|2027-01-19 00:00:00+00
OK    preço 100 -> 303 [] 10000|2|2027-01-19 00:00:00+00
OK    preço 19.99 -> 303 [] 1999|2|2027-01-19 00:00:00+00
OK    preço 1.234 -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    preço 1e3 -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    preço 1000000,01 -> 422 ["O preço máximo é R$ 1.000.000,00."]
OK    preço 100,999 -> 422 ["Informe um preço maior que zero, como 100,00."]
OK    lotação 1 -> 303 [] 10000|1|2027-01-19 00:00:00+00
OK    lotação 1e2 -> 422 ["Informe um número inteiro maior que zero."]
OK    lotação 2,0 -> 422 ["Informe um número inteiro maior que zero."]
OK    lotação enorme -> 422 ["A lotação máxima é 1.000.000."]
OK    preço enorme -> 422 ["O preço máximo é R$ 1.000.000,00."]
OK    nome 201 -> 422 ["Use até 200 caracteres."]
OK    nome 200 emoji/acentos -> 303 [] 10000|2|2027-01-19 00:00:00+00
OK    nome NUL -> 422 ["Informe o nome do evento."]
OK    nome NUL+espaço -> 422 ["Informe o nome do evento."]
OK    data 24:00 -> 422 ["Informe uma data e hora válidas."]
OK    data com fuso -> 422 ["Informe uma data e hora válidas."]
OK    data com segundos -> 422 ["Informe uma data e hora válidas."]
OK    data 9999 -> 303 [] 10000|2|10000-01-01 02:59:00+00
OK    data 0000 -> 422 ["A data e hora precisam estar no futuro."]
OK    minuto corrente 2026-12-19T14:40 -> 422
OK    daqui a ~2 min em Brasília 2026-12-19T14:42 -> 303
OK    1 min atrás -> 422
INFO  nome só com espaço de largura zero -> 303
OK    nome repetido -> 422 Informe o nome do evento.
OK    sem corpo -> 422
OK    JSON lotação 1.5 -> 422
OK    JSON quebrado -> 400
OK    tipo não aceito -> 415
OK    campos forjados ignorados
OK    422 mantém o digitado
OK    salvar sem mudar nada preserva a linha {"name":"Show Alfa","startsAt":"2027-01-18T21:00","venue":"Bar do Zé","capacity":"2","price":"100,00"}
OK    editar e publicar durante cancelamento não confirmado -> 409,409 após 2214 ms; banco Corrida|t|t 
OK    60 mudanças simultâneas: 303; final N59|59|5900
OK    publicado com data passada segue à venda (decisão do PRD) -> 200
OK    editar mantendo a data passada -> 422 A data e hora precisam estar no futuro.
INFO  /organizador/eventos/:id/cancelar -> 404
OK    GET .../editar -> 404
OK    cookie falso -> 303 /entrar

FALHAS: 0
```

- **Corrida com o cancelamento:** uma transação aberta no `psql` marcou `cancelled_at` e só confirmou 4 s depois. Editar e publicar, enviados nesse intervalo, esperaram a trava e responderam 409.
- **60 mudanças simultâneas:** nome, lotação e preço finais vêm da mesma requisição, sem mistura.
- **Logs da aplicação:** só a linha `Catraca escutando na porta 3000`; nenhum erro em toda a avaliação.
- **Rota de cancelar:** 404, como previsto, pois é de F07.

Caracteres invisíveis e ano limite:

```text
U+200B criar 303 /organizador/eventos/evt_sqdgi4t69ots8v5b
 publicar 303 vitrine "<h2><a href=\"/eventos/evt_sqdgi4t69ots8v5b\">[U+200B]</a></h2>" 200 200
U+00A0 criar 422 null
ano 9999 criar 303 /organizador/eventos/evt_iorzvaowtdcu8b4r
 publicar 303 vitrine "<h2><a href=\"/eventos/evt_iorzvaowtdcu8b4r\">Longe</a></h2>" 200 200
```

(`[U+200B]` marca aqui o caractere invisível, que aparece cru na saída original.)

## Defeitos

Nenhum defeito que viole critério do PRD ou item do contrato.

**Observação 1 (baixa, não bloqueante).** Um nome formado só por U+200B (espaço de largura zero) passa na validação, e o evento publicado fica na vitrine com título e link sem texto visível. O critério fala em nome vazio e este valor não é vazio: vazio, só espaços, U+00A0 e caractere nulo são rejeitados. Pela leitura do código, o local tem o mesmo tratamento (`trim`); isso não foi exercitado. Para reproduzir, com a sessão de A em `$COOKIE`:

```bash
curl -i -b "$COOKIE" localhost:3202/organizador/eventos \
  --data 'name=%E2%80%8B&venue=y&startsAt=2027-05-05T10:00&capacity=2&price=10'   # 303
curl -i -b "$COOKIE" -X POST localhost:3202/organizador/eventos/<id>/publicar      # 303
curl -s localhost:3202/                                                           # <a href="/eventos/<id>"> sem texto visível
```

## Encerramento

`CATRACA_PROJECT=catraca-eval-f02 CATRACA_PORT=3202 npm run reset`; depois, nenhum contêiner nem volume do projeto restou.

```text
reset tentativa 1 exit=0
```
