# Catraca

MVP de venda de ingressos para eventos pequenos, construído em modo agente a partir do brief: vitrine, área do organizador, API de parceiros e gateway de pagamento simulado.

## Como rodar

Pré-requisitos: Docker (com Compose) e Node.js LTS, em Linux, macOS ou Windows. Não é preciso `npm install`, `.env` nem chave de pagamento.

| Comando | O que faz |
|---|---|
| `npm run up` | Constrói e sobe tudo, já com a seed |
| `npm run down` | Encerra tudo; os dados ficam para a próxima subida |
| `npm run gates` | Roda checagem de tipos, lint e testes em contêineres próprios |
| `npm run reset` | Encerra tudo e apaga os dados |
| `npm run flow` | Com o produto no ar, executa os passos 2 a 16 do fluxo do avaliador (cerca de 1 min) |

A primeira execução baixa as imagens e as dependências; as seguintes usam cache.

## Endereços

- **Produto (`$WEB`):** http://localhost:3000
- **API de parceiros (`$API`):** http://localhost:3000 (rotas em `/api/partner`)

Se a porta 3000 estiver ocupada, use `CATRACA_PORT=3100 npm run up`, repetindo a variável nos outros comandos.

## Credenciais

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `catraca-a-123` |
| Organizador B | `organizador.b@catraca.test` | `catraca-b-123` |
| Participante | `participante@catraca.test` | `catraca-p-123` |

Chave de parceiro (`$KEY`, cabeçalho `X-Api-Key`): `catraca-parceiro-dev-key`

A entrada fica em `/entrar`, o cadastro de participante em `/cadastro` e a área do organizador em `/organizador`. A seed roda a cada subida e restaura essas contas.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD | [docs/PRD.md](docs/PRD.md) |
| Arquivo de estado | [docs/state.json](docs/state.json) |
| Porta de entrada dos agentes | [AGENTS.md](AGENTS.md) (o [CLAUDE.md](CLAUDE.md) aponta para ele) |
| Papéis do implementador e do avaliador | [.claude/agents/](.claude/agents/) |

Cada pasta de feature tem spec, plano, contrato e relatórios:

| Feature | Wave | Pasta | Documentos |
|---|---|---|---|
| F01 Fundação, contas e acesso | 1 | [F01-fundacao-contas](docs/features/F01-fundacao-contas/) | [spec](docs/features/F01-fundacao-contas/spec.md), [plano](docs/features/F01-fundacao-contas/plan.md), [contrato](docs/features/F01-fundacao-contas/contract.md), [relatórios](docs/features/F01-fundacao-contas/reports/) |
| F02 Eventos e vitrine | 2 | [F02-eventos-vitrine](docs/features/F02-eventos-vitrine/) | [spec](docs/features/F02-eventos-vitrine/spec.md), [plano](docs/features/F02-eventos-vitrine/plan.md), [contrato](docs/features/F02-eventos-vitrine/contract.md), [relatórios](docs/features/F02-eventos-vitrine/reports/) |
| F03 Núcleo de venda e gateway | 3 | [F03-venda-gateway](docs/features/F03-venda-gateway/) | [spec](docs/features/F03-venda-gateway/spec.md), [plano](docs/features/F03-venda-gateway/plan.md), [contrato](docs/features/F03-venda-gateway/contract.md), [relatórios](docs/features/F03-venda-gateway/reports/) |
| F04 Compra na vitrine e Meus ingressos | 4 | [F04-compra-vitrine](docs/features/F04-compra-vitrine/) | [spec](docs/features/F04-compra-vitrine/spec.md), [plano](docs/features/F04-compra-vitrine/plan.md), [contrato](docs/features/F04-compra-vitrine/contract.md), [relatórios](docs/features/F04-compra-vitrine/reports/) |
| F05 API de parceiros | 4 | [F05-api-parceiros](docs/features/F05-api-parceiros/) | [spec](docs/features/F05-api-parceiros/spec.md), [plano](docs/features/F05-api-parceiros/plan.md), [contrato](docs/features/F05-api-parceiros/contract.md), [relatórios](docs/features/F05-api-parceiros/reports/) |
| F06 Check-in e painel | 4 | [F06-checkin-painel](docs/features/F06-checkin-painel/) | [spec](docs/features/F06-checkin-painel/spec.md), [plano](docs/features/F06-checkin-painel/plan.md), [contrato](docs/features/F06-checkin-painel/contract.md), [relatórios](docs/features/F06-checkin-painel/reports/) |
| F07 Cancelamento de evento | 5 | [F07-cancelamento](docs/features/F07-cancelamento/) | [spec](docs/features/F07-cancelamento/spec.md), [plano](docs/features/F07-cancelamento/plan.md), [contrato](docs/features/F07-cancelamento/contract.md), [relatórios](docs/features/F07-cancelamento/reports/) |

### PRs da wave paralela

A wave 4 (F04, F05 e F06) foi implementada ao mesmo tempo por três agentes, cada um na sua branch e worktree, a partir do commit marcado com a tag `wave-4-base`.


| Feature | Branch | PR |
|---|---|---|
| F04 | `feat/f04-compra-vitrine` | [#1](https://github.com/michelspirlandeli/mba-ia-desafio-catraca./pull/1) |
| F05 | `feat/f05-api-parceiros` | [#2](https://github.com/michelspirlandeli/mba-ia-desafio-catraca./pull/2) |
| F06 | `feat/f06-checkin-painel` | [#3](https://github.com/michelspirlandeli/mba-ia-desafio-catraca./pull/3) |

## Decisões

### Stack
TypeScript executado direto pelo Node 24, Fastify, PostgreSQL 17 com SQL explícito e HTML renderizado no servidor, tudo em contêineres. A regra mais difícil do produto, a lotação sob concorrência, é um problema de banco, e sem ORM as travas ficam visíveis no código. Como recarregar a página basta, não há JavaScript no cliente nem etapa de build.

### R07: lotação sob concorrência
Toda compra abre uma transação e trava a linha do evento (`SELECT ... FOR UPDATE`). Só depois conta pendentes e confirmados e, se houver vaga, insere o ingresso. Compras do mesmo evento formam fila no banco, e eventos diferentes não se bloqueiam. Edição, check-in, resposta do gateway e cancelamento usam a mesma trava, o que também resolve as disputas entre eles.

- **Alternativas descartadas:** mutex em memória (não vale entre processos), contador de vagas (um segundo estado, que pode divergir) e isolamento `SERIALIZABLE` (exige repetir transações justamente no pico).
- **Como foi provado:** rajadas de 30 compras em lotação 5, repetidas em eventos novos, pelo núcleo, pela API e por dois processos ao mesmo tempo, contando as respostas e as linhas no banco. Fazem parte dos gates e dos relatórios da F03 e da F05.

Código: [src/tickets/purchase.ts](src/tickets/purchase.ts).

### Resposta assíncrona do gateway
A compra grava o ingresso pendente e, na mesma transação, um pedido de pagamento com a resposta e a hora em que ela chega. A requisição termina aí. Um laço na aplicação aplica as respostas vencidas a cada 200 ms.

- A fila fica no banco, então reiniciar a aplicação não perde resposta.
- A resposta só altera ingresso que ainda está pendente. Por isso, a que chega depois do cancelamento não muda nada.
- O número do cartão não é gravado nem logado.

| Final do cartão | Resposta | Tempo |
|---|---|---|
| `0001` | Aprova | 2 a 5 s |
| `0002` e qualquer outro | Recusa | 2 a 5 s |
| `0003` | Aprova | 30 a 40 s |
| `0004` | Recusa | 30 a 40 s |

`GATEWAY_DELAY_SCALE=0.1 npm run up` encurta os tempos no desenvolvimento. O padrão é `1`. Código: [src/payments/](src/payments/).

### Cancelamento
Evento e ingressos mudam na mesma transação, dentro da própria requisição. Não há intervalo em que o evento esteja cancelado e os ingressos não. Código: [src/cancellation/cancellation.ts](src/cancellation/cancellation.ts).

### Avaliação isolada do implementador
PRD, specs, planos e contratos foram escritos antes do código. Cada feature foi implementada por um subagente do Claude Code e avaliada por **outro**, criado com contexto vazio, que recebeu só o repositório, o contrato e a instrução de procurar defeitos. O avaliador usa ambiente próprio (projeto Docker e porta), não corrige código e commita apenas o relatório, que não muda depois. O merge só acontece com o relatório aprovando todos os itens.

Os relatórios atestam a feature no commit avaliado. O encontro de todas é cobrado por `npm run flow`, que exercita o produto só por HTTP, do mesmo jeito que o avaliador.

## Configuração opcional

| Variável | Padrão | Uso |
|---|---|---|
| `CATRACA_PORT` | `3000` | Porta no host |
| `CATRACA_PROJECT` | `catraca` | Nome do projeto Docker, para ter ambientes simultâneos |
| `PARTNER_API_KEY` | `catraca-parceiro-dev-key` | Chave de parceiro |
| `GATEWAY_DELAY_SCALE` | `1` | Multiplica os tempos do gateway simulado |
