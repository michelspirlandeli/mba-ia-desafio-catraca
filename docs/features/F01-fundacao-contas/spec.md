# F01. Fundação, contas e acesso: spec

Critérios: F01-AC1 a AC6 no [PRD](../../PRD.md).

## Stack
Node 24 rodando TypeScript direto (type stripping, sem build), Fastify 5 com `@fastify/cookie` e `@fastify/formbody`, `pg` sem ORM, PostgreSQL 17, HTML renderizado no servidor e sem JavaScript no cliente. Testes com `node:test`, lint com Biome. Dependências de desenvolvimento: `typescript`, `@types/node`, `@types/pg`, `@biomejs/biome`.

Por quê: a regra difícil (R07) é de banco, e o SQL explícito deixa as travas visíveis. Páginas de servidor bastam, já que recarregar é suficiente.

## Ambiente
- `docker-compose.yml`: serviços `db` (volume nomeado, healthcheck, **sem porta no host**) e `app` (porta `${CATRACA_PORT:-3000}:3000`, healthcheck em `/healthz`). Valores padrão para tudo; `.env` não é necessário.
- `scripts/{up,down,reset,gates}.mjs`: Node puro, sem dependências, chamam `docker compose -p ${CATRACA_PROJECT:-catraca}`. `up` usa `up -d --build --wait --remove-orphans` e imprime o endereço. `down` remove contêineres e rede e mantém o volume. `reset` remove também o volume. Repassam o código de saída. Funcionam em Linux, macOS e Windows, com caminho com espaços e acentos.
- `docker-compose.gates.yml`: projeto `${CATRACA_PROJECT:-catraca}-gates`, com Postgres em `tmpfs` (`fsync=off`) e o serviço `gates`, sem portas. `gates.mjs` sempre limpa o projeto no fim, passando ou falhando, e devolve o código de saída.
- Dentro do contêiner, tipos, lint e testes rodam ao mesmo tempo; a saída de cada um é impressa e qualquer falha faz o todo falhar.
- Dockerfile em estágios, com `npm ci` em camada de cache; a imagem do `app` não leva dependências de desenvolvimento. Sem bind mounts. `.dockerignore` exclui `node_modules`, `.git`, `.worktrees`, `docs`.
- A aplicação encerra de forma limpa com SIGTERM.

## Configuração (`src/config.ts`)
`loadConfig(env)` → `{ port, databaseUrl, partnerApiKey, gatewayDelayScale }`. Padrões: chave `catraca-parceiro-dev-key`, escala `1`.

## Banco
- `src/db/pool.ts`: `createPool(url)`; `withTransaction(pool, fn)` (BEGIN/COMMIT/ROLLBACK, libera a conexão); tipo `Db` que aceita pool ou cliente.
- `src/db/migrate.ts`: aplica `migrations/*.sql` em ordem, cada uma em transação, registra em `schema_migrations`, com advisory lock.
- `migrations/001_accounts.sql`: `users(id text pk, name, email unique em minúsculas, password_hash, role check in ('organizer','participant'), created_at)`; `sessions(token_hash pk, user_id fk, expires_at)`.
- `src/ids.ts`: `newId('usr')` → `usr_` + 16 caracteres aleatórios `[0-9a-z]` de `node:crypto`; `isId(prefix, value)` valida o formato, para que id malformado vire 404 e nunca erro 500 do banco.

## Seed (`src/db/seed.ts`)
Executada na subida, após as migrações, por upsert no e-mail (restaura nome, senha e papel):

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `catraca-a-123` |
| Organizador B | `organizador.b@catraca.test` | `catraca-b-123` |
| Participante | `participante@catraca.test` | `catraca-p-123` |

Também roda sozinha: `docker compose ... exec app node src/db/seed.ts`.

## HTTP
- `src/app.ts`: `buildApp({ pool, config })` → instância Fastify, sem escutar porta, para testes com `inject`. `src/server.ts` migra, carrega a seed e escuta em `0.0.0.0`.
- `src/http/html.ts`: template `html` que escapa toda interpolação, aceita `Html` aninhado e arrays; `raw` para exceções.
- `src/http/layout.ts`: `renderPage(reply, request, { title, body, status? })`, com navegação por papel, `Cache-Control: no-store` e CSS simples próprio.
- Erros: 404 e 500 em HTML genérico, sem vazar detalhe. Corpo de formulário inválido nunca gera 500.

## Contas
- Senha com `scrypt` e sal; mínimo de 6 caracteres. E-mail aparado e em minúsculas.
- Sessão: token aleatório em cookie `catraca_session` (HttpOnly, SameSite=Lax, 7 dias); no banco só o SHA-256. Sair apaga a sessão do banco.
- Rotas: `GET/POST /cadastro`, `GET/POST /entrar`, `POST /sair`. Campos `name`, `email`, `password`, com `<label>`. Após entrar ou cadastrar: organizador vai para `/organizador`, participante para `/`. Cadastro já entra. E-mail repetido: 409 com mensagem; credencial errada: 401 com mensagem única; campo inválido: 422.
- O cadastro ignora qualquer campo `role`: grava sempre `participant`.

## Provê
- `request.user: { id, name, email, role } | null` em toda rota.
- `requireRole(role)`: preHandler. Visitante → 303 para `/entrar`; outro papel → 403.
- `GET /organizador` protegido, com conteúdo provisório ("Meus eventos"), que F02 substitui. `GET /` provisória, idem.
- `buildApp`, `withTransaction`, `renderPage`, `html`, `newId`, `isId`, `config.partnerApiKey`.
- Testes: `test/helpers.ts` com `createTestApp()` (banco novo por arquivo de teste, migrado e com seed, `close()` que o remove) e `login(app, email, password)` → cabeçalho de cookie. Arquivos de teste rodam em paralelo sem se afetar.

## Consome
Nada.
