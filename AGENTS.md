# AGENTS.md

Porta de entrada dos agentes da Catraca: MVP de venda de ingressos para eventos pequenos.

## Comandos

Só exigem Docker e Node.js no host; nenhum pede `npm install`.

| Comando | O que faz |
|---|---|
| `npm run up` | Constrói, sobe, migra, carrega a seed e espera a aplicação ficar saudável em http://localhost:3000 |
| `npm run down` | Encerra tudo que a subida iniciou (os dados ficam no volume) |
| `npm run reset` | Igual ao `down`, apagando também os dados |
| `npm run gates` | Checagem de tipos, lint e testes em contêineres próprios, sem tocar no ambiente de `up` |
| `npm run flow` | Com o ambiente no ar e o gateway no tempo padrão, executa os passos 2 a 16 do fluxo do avaliador por HTTP |

Para ter ambientes simultâneos (worktrees, avaliação), use nome e porta próprios em **todos** os comandos:

```bash
CATRACA_PROJECT=catraca-f04 CATRACA_PORT=3104 npm run up
CATRACA_PROJECT=catraca-f04 CATRACA_PORT=3104 npm run reset   # ao terminar
CATRACA_PROJECT=catraca-f04 npm run gates
```

`GATEWAY_DELAY_SCALE=0.1` encurta o gateway simulado em testes locais. O padrão é `1`, e só ele vale como prova dos tempos do brief.

## Mapa dos artefatos

| O quê | Onde |
|---|---|
| PRD, grafo, waves e critérios cross-feature | `docs/PRD.md` |
| Spec, plano e contrato de cada feature | `docs/features/F0X-*/{spec,plan,contract}.md` |
| Relatórios de avaliação | `docs/features/F0X-*/reports/avaliacao-NN.md` |
| Estado do projeto | `docs/state.json` |
| Papéis dos agentes | `.claude/agents/{implementador,avaliador}.md` |
| Código / migrações / testes | `src/` / `migrations/` / `test/` |

## Como trabalhar

1. Leia `docs/state.json`, o PRD e a pasta da sua feature. As specs das features consumidas dizem quais funções reutilizar.
2. Uma feature por branch (`feat/f0X-nome`), com commits pequenos. Integração na `main` por PR, só depois de um relatório que aprove todos os itens.
3. Quem implementa não avalia. O avaliador não corrige código.
4. Relatório commitado é imutável: nova avaliação, novo arquivo.

## Regras do código

- **Trava do evento.** Toda operação que muda vagas, ingressos ou o ciclo de vida de um evento abre transação e chama `lockEvent` antes de ler ou escrever. A ordem das travas é sempre evento → ingresso. Nada de mutex em memória.
- **Status.** Ingresso só muda de status por `UPDATE` condicionado ao status de origem.
- **Uma fonte por definição.** Vagas, compra, à venda e formatação de dinheiro e data têm uma função cada; reutilize, não reescreva o SQL.
- **Dinheiro** em centavos inteiros. **Datas** em `timestamptz`, exibidas em UTC−03:00.
- **HTML** só pelo template `html`, que escapa valores. As páginas funcionam sem JavaScript.
- **Posse.** Recurso de outro organizador responde 404, sem dado nenhum.
- **Textos fixos do brief** aparecem exatos, e só quando a situação ocorre: não os cite em ajuda ou exemplo na tela.
- O TypeScript roda direto no Node (type stripping): só sintaxe apagável, e imports com a extensão `.ts`.
- Número de cartão nunca é gravado nem logado.
- Correção de defeito vem com um teste que falhava antes.
