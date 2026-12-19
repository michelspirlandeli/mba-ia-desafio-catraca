# Catraca

MVP de venda de ingressos para eventos pequenos.

## Como rodar

Precisa só de Docker (com Compose) e Node.js LTS. Não é preciso `npm install` nem `.env`.

| Comando | O que faz |
|---|---|
| `npm run up` | Constrói e sobe tudo, já com a seed, em http://localhost:3000 |
| `npm run down` | Encerra tudo; os dados ficam para a próxima subida |
| `npm run reset` | Encerra tudo e apaga os dados |
| `npm run gates` | Roda checagem de tipos, lint e testes em contêineres próprios |

A primeira execução baixa as imagens e as dependências; as seguintes usam cache.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `catraca-a-123` |
| Organizador B | `organizador.b@catraca.test` | `catraca-b-123` |
| Participante | `participante@catraca.test` | `catraca-p-123` |

A seed roda a cada subida e restaura essas contas. Para rodar sozinha, com o ambiente no ar:

```bash
docker compose -p catraca exec app node src/db/seed.ts
```

Novas contas de participante são criadas em `/cadastro`.

## Configuração

Tudo tem valor padrão. Para mudar, defina a variável antes do comando:

| Variável | Padrão | Uso |
|---|---|---|
| `CATRACA_PORT` | `3000` | Porta no host |
| `CATRACA_PROJECT` | `catraca` | Nome do projeto Docker, para ter ambientes simultâneos |
| `PARTNER_API_KEY` | `catraca-parceiro-dev-key` | Chave de parceiro |
| `GATEWAY_DELAY_SCALE` | `1` | Multiplica os tempos do gateway simulado |

Use os mesmos `CATRACA_PROJECT` e `CATRACA_PORT` em todos os comandos de um ambiente.

## Vendas pela linha de comando

Com o ambiente no ar, para exercitar a venda sem passar por um canal:

```bash
docker compose -p catraca exec app node src/cli/tickets.ts buy <eventId> <cartão> [--user <email>]
docker compose -p catraca exec app node src/cli/tickets.ts show <ticketId>
docker compose -p catraca exec app node src/cli/tickets.ts burst <eventId> <cartão> <n>
```

O final do cartão (16 dígitos) decide a resposta do gateway simulado:

| Final | Resposta | Tempo |
|---|---|---|
| `0001` | Aprova | 2 a 5 s |
| `0002` e qualquer outro | Recusa | 2 a 5 s |
| `0003` | Aprova | 30 a 40 s |
| `0004` | Recusa | 30 a 40 s |

## Documentação

O [AGENTS.md](AGENTS.md) é a porta de entrada: mapa dos artefatos, regras do código e forma de trabalho.
