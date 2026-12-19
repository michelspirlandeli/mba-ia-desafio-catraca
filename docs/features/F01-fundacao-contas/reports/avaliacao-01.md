# F01: avaliação 01

| Campo | Valor |
|---|---|
| Feature | F01. Fundação, contas e acesso |
| Data e hora | 2026-12-19 14:31:26 -0300 |
| Commit avaliado | `1755dfed0e8cb520b5300cc978dd5258740b899a` |
| Branch | `feat/f01-fundacao` |
| Ferramenta e modelo | Claude Code (subagente avaliador, contexto vazio), Claude Opus 5.5 (`claude-opus-5-5`) |
| Isolamento | O avaliador não implementou a feature nem recebeu a conversa do implementador; partiu só do repositório. Execução em clones descartáveis do commit, com `CATRACA_PROJECT=catraca-eval-f01` e `CATRACA_PORT=3201` |
| Host | Windows 11, Git Bash, Node v20.20.1, npm 10.8.2, Docker 29.7.2 |
| Gateway | Tempo padrão (`GATEWAY_DELAY_SCALE` não definida) |

A árvore do repositório estava limpa antes da avaliação (`git status --short` sem saída).

## Veredito: APROVADA

Os 11 itens do contrato passaram, e as tentativas extras não violaram nenhum critério de F01-AC1 a F01-AC6. Há uma observação, não bloqueante, sobre envios acima de 1 MB.

| Item | Veredito | Evidência resumida |
|---|---|---|
| C01 | Passou | Clone sem `node_modules` nem `.env`; `npm run up` saiu com 0 e `GET /` respondeu 200 |
| C02 | Passou | `down` saiu com 0; conexão recusada na porta; nenhum contêiner do projeto |
| C03 | Passou | Segundo `up` saiu com 0 com o volume mantido (11 usuários antes e depois); as três contas entraram |
| C04 | Passou | Seed rodada mais duas vezes, saída 0; 2 organizadores e 1 participante |
| C05 | Passou | Cadastro já entra; após sair, o cookie antigo é tratado como visitante; nova entrada funciona |
| C06 | Passou | 409 com o e-mail em maiúsculas; 401 com a mesma mensagem nos dois casos; 422 nos campos vazios; nenhum 500 |
| C07 | Passou | Cadastro com `role=organizer`: 403 em `/organizador` e `participant` no banco |
| C08 | Passou | Visitante 303 para `/entrar`; participante 403; organizador A 200 |
| C09 | Passou | Saída 0, mostrou tipos, lint e 19 testes; nenhum contêiner restante |
| C10 | Passou | Saída 1 para erro de tipo, de lint e de teste, cada um acusado só na sua checagem |
| C11 | Passou | O nome aparece como `&lt;script&gt;alert(1)&lt;/script&gt;` |

## Evidências

### C01
```text
$ git clone <repositório> app && cd app && npm run up
 Container catraca-eval-f01-app-1 Healthy

Catraca no ar: http://localhost:3201
exit=0    (6,6 s, com camadas do Docker em cache; a construção sem cache está nas extras)
$ curl -s -o /dev/null -w '%{http_code}\n' localhost:3201/
200
$ docker ps -a --filter name=catraca
catraca-eval-f01-app-1 Up 1 second (healthy) 0.0.0.0:3201->3000/tcp, [::]:3201->3000/tcp
catraca-eval-f01-db-1 Up 4 seconds (healthy) 5432/tcp
```

### C02, C03, C04 e extras de operação
Comandos: `npm run down`, `curl`, `docker ps -a` filtrado pelo projeto, `npm run up`, `POST /entrar` com as três contas, `docker compose -p catraca-eval-f01 exec -T app node src/db/seed.ts` e consultas com `psql`. `curl exit=7` é a conexão recusada esperada. O bloco segue com `up` com tudo no ar, reinício e parada do banco e SIGTERM; a consulta com `m…`, `j…` e `c…` traz as contas criadas com `role` forjado e na disputa por e-mail.

```text
--- C06 mensagens
      <p class="error" role="alert">E-mail ou senha incorretos.</p>
HTTP 401
      <p class="error" role="alert">E-mail ou senha incorretos.</p>
HTTP 401
--- corpo 2MB
413
--- logs app antes do down
app-1  | Catraca escutando na porta 3000
 total
-------
    11
(1 row)

--- C02
 Container catraca-eval-f01-app-1 Removing
 Container catraca-eval-f01-app-1 Removed
 Container catraca-eval-f01-db-1 Stopping
 Container catraca-eval-f01-db-1 Stopped
 Container catraca-eval-f01-db-1 Removing
 Container catraca-eval-f01-db-1 Removed
 Network catraca-eval-f01_default Removing
 Network catraca-eval-f01_default Removed
exit=0
curl: (7) Failed to connect to localhost:3201 after 4 ms: Could not connect to server
curl exit=7
conteineres: []
catraca-eval-f01_db-data
--- C03

Catraca no ar: http://localhost:3201
exit=0
organizador.a 303 http://localhost:3201/organizador
organizador.b 303 http://localhost:3201/organizador
participante 303 http://localhost:3201/
 total
-------
    11
(1 row)

--- C04
Seed carregada.
exit=0
Seed carregada.
exit=0
    role     | count
-------------+-------
 organizer   |     2
 participant |     1
(2 rows)

 organizadores_total | a | p
---------------------+---+---
                   2 | 1 | 1
(1 row)

organizador.a 303 http://localhost:3201/organizador
organizador.b 303 http://localhost:3201/organizador
participante 303 http://localhost:3201/
     email      |    role
----------------+-------------
 m13570@ex.test | participant
 j1463@ex.test  | participant
 c10416@ex.test | participant
(3 rows)

--- up com tudo no ar
Catraca no ar: http://localhost:3201
exit=0
--- reinicio do banco com app no ar
organizador.a 303 http://localhost:3201/organizador
organizador.b 303 http://localhost:3201/organizador
participante 303 http://localhost:3201/
catraca-eval-f01-app-1 Up 17 seconds (healthy)
catraca-eval-f01-db-1 Up 6 seconds (healthy)
--- banco parado
      <h1>Erro inesperado</h1>
      <p>Algo deu errado. Tente de novo em instantes.</p>
HTTP 500
/ 200
organizador.a 303 http://localhost:3201/organizador
organizador.b 303 http://localhost:3201/organizador
participante 303 http://localhost:3201/
--- SIGTERM

real	0m0.643s
user	0m0.015s
sys	0m0.106s
0
--- dev deps na imagem
node
```
Em "dev deps na imagem", a única linha é o usuário do contêiner (`node`): nenhuma dependência de desenvolvimento foi encontrada.

### C05, C06, C07, C08, C11 e extras HTTP
Script com `curl` contra `http://localhost:3201`; cada `---` nomeia o passo. A saída traz status, `Location`, `Set-Cookie` e trechos da página. Esta é a execução final: antes, o filtro de exibição do avaliador cortava textos (os status foram os mesmos), e uma repetição foi interrompida no envio de 2 MB, tratado na observação abaixo. As sessões foram apagadas com o ambiente.

```text
--- C05 cadastro
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=eVnNUYga-1sUvd2Ur9XAo_V9iimXwGQyB-b2yRFHWhM; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
--- C05 GET / logada
HTTP/1.1 200 OK
<span class="user">Ana Teste</span>
>Sair<
<h1>Eventos</h1>
--- C05 sair
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=; Max-Age=0; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax
--- C05 cookie antigo
HTTP/1.1 200 OK
href="/entrar">Entrar<
<h1>Eventos</h1>
--- C05 entrar
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=w8nsz_F9fjLsxGJtbJIBFP0mtbN847SppUi0jziGjTM; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 200 OK
<span class="user">Ana Teste</span>
>Sair<
<h1>Eventos</h1>
--- C06 repetido
HTTP/1.1 409 Conflict
href="/entrar">Entrar<
<h1>Criar conta</h1>
role="alert">Este e-mail já está cadastrado.</p>
href="/entrar">Entrar<
--- C06 senha errada
HTTP/1.1 401 Unauthorized
href="/entrar">Entrar<
<h1>Entrar</h1>
role="alert">E-mail ou senha incorretos.</p>
--- C06 inexistente
HTTP/1.1 401 Unauthorized
href="/entrar">Entrar<
<h1>Entrar</h1>
role="alert">E-mail ou senha incorretos.</p>
--- C06 cadastro vazio/invalido [name=&email=&password=]
HTTP/1.1 422 Unprocessable Entity
href="/entrar">Entrar<
<h1>Criar conta</h1>
role="alert">Informe o nome.</p>
role="alert">Informe um e-mail válido.</p>
role="alert">A senha precisa de pelo menos 6 caracteres.</p>
href="/entrar">Entrar<
--- C06 cadastro vazio/invalido []
HTTP/1.1 422 Unprocessable Entity
href="/entrar">Entrar<
<h1>Criar conta</h1>
role="alert">Informe o nome.</p>
role="alert">Informe um e-mail válido.</p>
role="alert">A senha precisa de pelo menos 6 caracteres.</p>
href="/entrar">Entrar<
--- C06 cadastro vazio/invalido [name=A&email=ruim&password=123456]
HTTP/1.1 422 Unprocessable Entity
href="/entrar">Entrar<
<h1>Criar conta</h1>
role="alert">Informe um e-mail válido.</p>
href="/entrar">Entrar<
--- C06 cadastro vazio/invalido [name=A&email=q@q.qq&password=123]
HTTP/1.1 422 Unprocessable Entity
href="/entrar">Entrar<
<h1>Criar conta</h1>
role="alert">A senha precisa de pelo menos 6 caracteres.</p>
href="/entrar">Entrar<
--- C06 cadastro vazio/invalido [name=%20&email=q@q.qq&password=123456]
HTTP/1.1 422 Unprocessable Entity
href="/entrar">Entrar<
<h1>Criar conta</h1>
role="alert">Informe o nome.</p>
href="/entrar">Entrar<
--- C06 entrar vazio
HTTP/1.1 422 Unprocessable Entity
href="/entrar">Entrar<
<h1>Entrar</h1>
role="alert">Informe o e-mail e a senha.</p>
--- C07
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=mewSNsOiSkCp7ZztBhns5t_m66_oIzKvZ02Olp4P8rE; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 403 Forbidden
<span class="user">Mal</span>
>Sair<
<h1>Acesso negado</h1>
--- C08 visitante
HTTP/1.1 303 See Other
location: /entrar
--- C08 participante
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=xUpVg2L36Al7YTw500rEhA2R7O4gSSkbExozGj5AruQ; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 403 Forbidden
<span class="user">Participante</span>
>Sair<
<h1>Acesso negado</h1>
--- C08 organizador.a
HTTP/1.1 303 See Other
location: /organizador
set-cookie: catraca_session=dlNe4rGxBKS_FeAPZ-6mt5T1E_lsIlVLOJXMisQe5a4; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 200 OK
<span class="user">Organizador A</span>
>Sair<
<h1>Meus eventos</h1>
--- C08 organizador.b
HTTP/1.1 303 See Other
location: /organizador
set-cookie: catraca_session=eiQoY5Ryyj_ovGuwtCdpISyxWxqMo_frRbQ1yVfBTSo; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 200 OK
<span class="user">Organizador B</span>
>Sair<
<h1>Meus eventos</h1>
--- C11
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=Nfsgn2Dug4MqkMOqYbEGFloNE7PWo_pdnbtj6JwqEDA; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 200 OK
29:    <span class="user">&lt;script&gt;alert(1)&lt;/script&gt;</span>
--- C11 reexibido em form
HTTP/1.1 422 Unprocessable Entity
32:        <input id="name" name="name" autocomplete="name" value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;">
35:        <input id="email" name="email" inputmode="email" autocomplete="email" value="&quot;&gt;&lt;b&gt;">
=== EXTRAS
--- json role
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=1fgUF9BCuJwGU9_LL1tNCwbmy_2roxYOPPCG3HAZNUw; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 403 Forbidden
--- proto/array
HTTP/1.1 422 Unprocessable Entity
--- json invalido/null/multipart/xml
HTTP/1.1 400 Bad Request
HTTP/1.1 422 Unprocessable Entity
HTTP/1.1 415 Unsupported Media Type
HTTP/1.1 415 Unsupported Media Type
--- post sem corpo
HTTP/1.1 422 Unprocessable Entity
HTTP/1.1 422 Unprocessable Entity
--- nul e surrogate
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=hsM-ldzfEDvMevmXqCuX6RNGtLsH1FwHxSw2CyXy50U; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=mVlK49h2dGsirS3m38HKpyS21uJ-QqvnSBohjejJ3N0; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
HTTP/1.1 422 Unprocessable Entity
HTTP/1.1 303 See Other
location: /
set-cookie: catraca_session=3qxjIj6cQhwhDe8pLNxZ7KRseb9CilYVbfs3wwswGFs; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
--- cookies ruins
HTTP/1.1 200 OK
HTTP/1.1 303 See Other
location: /entrar
HTTP/1.1 200 OK
HTTP/1.1 303 See Other
location: /entrar
HTTP/1.1 200 OK
HTTP/1.1 303 See Other
location: /entrar
HTTP/1.1 200 OK
HTTP/1.1 303 See Other
location: /entrar
HTTP/1.1 200 OK
HTTP/1.1 303 See Other
location: /entrar
--- variacoes de /organizador
HTTP/1.1 404 Not Found
HTTP/1.1 404 Not Found
HTTP/1.1 404 Not Found
HTTP/1.1 403 Forbidden
HTTP/1.1 403 Forbidden
HTTP/1.1 303 See Other
location: /entrar
HTTP/1.1 404 Not Found
--- url malformada e 404
HTTP/1.1 400 Bad Request
HTTP/1.1 404 Not Found
href="/entrar">Entrar<
<h1>Página não encontrada</h1>
--- logado em /entrar
HTTP/1.1 303 See Other
location: /organizador
HTTP/1.1 303 See Other
location: /organizador
--- troca de login invalida sessao anterior
HTTP/1.1 303 See Other
location: /
HTTP/1.1 303 See Other
location: /entrar
--- email com espacos e maiusculas no login
HTTP/1.1 303 See Other
location: /organizador
set-cookie: catraca_session=BGMPUaQDh0ENak6jcU8BOg6VLec1yNEUy39px0Sa4NI; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
--- 20 cadastros simultaneos do mesmo email
      1 303
     19 409
```

### C09
Linhas de construção e de contêineres omitidas.

```text
$ npm run gates
===== Lint (0.2 s) =====
Checked 32 files in 60ms. No fixes applied.

===== Tipos (0.6 s) =====
Sem apontamentos.

===== Testes (2.7 s) =====
✔ AC3: cadastra, sai de fato e entra de novo (862.196026ms)
✔ AC3: e-mail repetido responde 409, mesmo com outra caixa (89.170943ms)
✔ AC3: cadastros simultâneos do mesmo e-mail criam uma conta só (186.33786ms)
✔ AC3: senha errada e e-mail inexistente respondem 401 com a mesma mensagem (192.791066ms)
✔ AC3: campos inválidos respondem 422 (12.836641ms)
✔ corpo estranho nunca gera 500 (17.849524ms)
✔ AC4: o cadastro ignora o papel informado (104.445962ms)
✔ AC5: a área de organizador só abre para organizador (228.26614ms)
✔ nome com HTML aparece escapado (150.441078ms)
✔ sessão vencida ou inventada não vale, e o banco não guarda o token (82.585897ms)
✔ endereço inexistente responde 404 em HTML genérico (624.333232ms)
✔ erro inesperado responde 500 sem vazar detalhe (8.099512ms)
✔ a página inicial responde 200 sem cache (10.369283ms)
✔ AC2: migrar e carregar a seed de novo não duplica e restaura as contas (1196.844549ms)
✔ withTransaction grava no sucesso e desfaz no erro (6.464301ms)
✔ ids têm prefixo e formato verificável (1.040728ms)
✔ a configuração tem padrões e rejeita valor inválido (0.756162ms)
✔ html escapa toda interpolação (2.011397ms)
✔ html aceita trechos aninhados, listas, raw e valores vazios (0.464499ms)
ℹ tests 19
ℹ suites 0
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2628.136754

===== Resultado =====
OK    Tipos
OK    Lint
OK    Testes

Gates: passaram.

real	0m9.223s
user	0m0.077s
sys	0m0.182s
exit=0
$ docker ps -a --filter name=catraca-eval-f01-gates -q | wc -l
0
```

### C10
Em outro clone, um defeito por vez, removido antes do caso seguinte: `const n: number = 'x'`; `debugger` e `==`; `assert.equal(1, 2)`. Trechos da saída:

```text
--- tipo: exit=1
src/zz.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.
===== Resultado =====
FALHA Tipos
OK    Lint
OK    Testes
--- lint: exit=1
src/zz.ts:2:3 lint/suspicious/noDebugger  FIXABLE  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
src/zz.ts:3:12 lint/suspicious/noDoubleEquals  FIXABLE  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
===== Resultado =====
OK    Tipos
FALHA Lint
OK    Testes
--- teste: exit=1
✖ quebra de propósito (20.438682ms)
✖ quebra de propósito (20.438682ms)
===== Resultado =====
OK    Tipos
OK    Lint
FALHA Testes
```

## Tentativas extras

- **Papel:** `role` repetido e cadastro por JSON com `role: organizer` criam participante. Variações de caminho (`/organizador/`, `//organizador`, `/%6frganizador`) não contornam a guarda.
- **Entradas estranhas:** JSON inválido, `null`, multipart, XML, byte nulo, UTF-8 inválido, campos repetidos e cookies malformados. Nenhum 5xx.
- **Concorrência:** 20 cadastros simultâneos do mesmo e-mail deram um 303 e 19 respostas 409.
- **Sessão:** entrar com outra conta invalida a sessão anterior.
- **Banco:** após reinício ou parada, a aplicação se recupera sozinha. Com ele parado, `POST /entrar` responde 500 genérico, sem detalhe interno.
- **Construção sem cache, em caminho com espaço e acento:** no clone `cópia com espaço`, `docker compose build --no-cache app`, `npm run up` (porta 3211, `GET /` 200) e `npm run reset` saíram com 0, sem contêiner nem volume restante.
- **Porta ocupada:** `npm run up` sai com 1 e mostra `port is already allocated`.

## Defeitos

Nenhum que viole critério do PRD ou item do contrato.

### Observação: envio acima de 1 MB pode ficar sem resposta no host
Um `POST /entrar` com 2 MB ou 5 MB, feito do host, às vezes não recebe resposta, e o cliente espera até o próprio limite de tempo; um `curl` sem limite ficou parado por mais de 2 minutos. O mesmo envio feito de dentro do contêiner terminou em milissegundos, quase sempre com 413 (uma vez com `EPIPE`). A causa não foi isolada, mas a diferença aponta para o encaminhamento de porta do Docker Desktop quando o servidor responde e fecha antes de ler o corpo todo. A aplicação seguiu respondendo a outras requisições, e nenhum formulário do produto chega a esse tamanho.

Para reproduzir: `head -c 2000000 /dev/zero | tr '\0' a > big` e, algumas vezes, `curl -m 8 -H 'Expect:' -o /dev/null -w '%{http_code}\n' localhost:3201/entrar --data-binary @big`. Saída de um script Node equivalente (bytes enviados e resultado):

```text
--- host
1100000 status 413 connection close 29 ms
1100000 status 413 connection close 4 ms
1100000 status 413 connection close 3 ms
2000000 sem resposta em 8 s
2000000 erro ECONNRESET 8021 ms
2000000 status 413 connection close 9 ms
2000000 status 413 connection close 6 ms
5000000 sem resposta em 8 s
5000000 erro ECONNRESET 8010 ms
5000000 sem resposta em 8 s
5000000 erro ECONNRESET 8016 ms
5000000 sem resposta em 8 s
5000000 erro ECONNRESET 8007 ms
--- dentro do contêiner
1100000 status 413 connection close 6 ms
1100000 status 413 connection close 2 ms
1100000 status 413 connection close 2 ms
2000000 status 413 connection close 3 ms
2000000 status 413 connection close 3 ms
2000000 status 413 connection close 2 ms
5000000 erro EPIPE 5 ms
5000000 status 413 connection close 4 ms
5000000 status 413 connection close 5 ms
```

## Limpeza

`npm run reset` saiu com 0. Nenhum contêiner, volume ou rede `catraca-eval*` restou.
