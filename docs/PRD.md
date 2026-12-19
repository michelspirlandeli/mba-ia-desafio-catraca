# PRD: Catraca (MVP)

## 1. Problema e objetivo

A Catraca vende ingressos para eventos pequenos (shows em bar, workshops, meetups). A primeira tentativa do MVP falhou nos encontros entre features: evento cancelado deixava gente entrar, o painel somava estorno como receita e um show de 100 lugares vendeu 112 ingressos.

O objetivo deste MVP é cumprir as regras R01 a R13 **quando as features se encontram**. Por isso cada dependência entre features tem pelo menos um critério próprio (seção 6).

## 2. Usuários

| Perfil | O que faz |
|---|---|
| Visitante | Sem login, vê a vitrine |
| Participante | Cria conta, entra, sai, compra e vê os próprios ingressos |
| Organizador | Vem da seed; cria e opera os próprios eventos |
| Parceiro | Sistema externo; vende pela API com uma chave |

## 3. Vocabulário comum

Status do ingresso (rótulo na interface / valor na API): pendente/`pending`, confirmado/`confirmed`, recusado/`declined`, cancelado/`cancelled`, estornado/`refunded`. Check-in não é status: é o campo `checkedIn`.

- **Vagas ocupadas** = pendentes + confirmados.
- **Vagas disponíveis** = lotação − vagas ocupadas; em evento cancelado, zero.
- **À venda** = publicado e não cancelado.

### Regras do brief

| Regra | Resumo |
|---|---|
| R01 | Campos do evento; lotação ≥ 1, preço > 0, início no futuro ao criar e ao editar |
| R02 | Nasce rascunho; só publicado e não cancelado aparece e vende |
| R03 | Lotação nunca menor que as vagas ocupadas; preço novo vale só para compras seguintes |
| R04 | Página de gestão com URL própria: editar, publicar, cancelar, check-in e painel |
| R05 | Definição de vagas ocupadas e disponíveis |
| R06 | Um ingresso por compra; nasce pendente, ocupa vaga, responde sem esperar o gateway |
| R07 | Sem vaga, recusa (`Ingressos esgotados` / `sold_out`); nunca passa da lotação, nem em simultâneo |
| R08 | Aprovação confirma; recusa libera a vaga |
| R09 | Código único; "Meus ingressos" mostra evento, status e código |
| R10 | Check-in com cinco mensagens, em ordem de precedência |
| R11 | Cancelamento irreversível; em até 10 s confirmados → estornados, pendentes → cancelados; gateway tardio não muda nada |
| R12 | Painel com seis números, somando vitrine e API |
| R13 | Organizador só vê e opera os próprios eventos; participante e visitante não entram na área |

## 4. Features

### F01. Fundação, contas e acesso
- **Provê:** ambiente executável (subir, derrubar, gates), configuração (inclusive a chave de parceiro), acesso ao banco com transações e migrações, seed, layout HTML, sessão do usuário e guarda por papel.
- **Consome:** nada.

| ID | Critério de aceite | Regras |
|---|---|---|
| F01-AC1 | Em um clone limpo, o comando de subida deixa a aplicação acessível com a seed carregada; derrubar encerra todos os contêineres e portas; subir de novo funciona | – |
| F01-AC2 | A seed cria dois organizadores e um participante e pode rodar de novo sem erro nem duplicação | – |
| F01-AC3 | Um visitante cria conta de participante com nome, e-mail e senha, entra e sai; e-mail repetido e credencial errada são rejeitados | – |
| F01-AC4 | O cadastro só cria participante, mesmo que a requisição tente informar outro papel | R13 |
| F01-AC5 | A área de organizador redireciona visitante para o login e responde 403 a participante | R13 |
| F01-AC6 | O comando de gates roda checagem de tipos, lint e testes automatizados, e falha se um deles falhar | – |

### F02. Eventos e vitrine
- **Provê:** evento com ciclo de vida (rascunho, publicado, cancelado), trava de evento para operações concorrentes, página de gestão com URL própria, consulta de eventos à venda e vitrine.
- **Consome:** F01 (sessão, guarda de papel, banco, layout).

| ID | Critério de aceite | Regras |
|---|---|---|
| F02-AC1 | Criar evento válido gera rascunho; nome ou local vazio, lotação não inteira ou < 1, preço ≤ 0 e data que não esteja no futuro são rejeitados | R01, R02 |
| F02-AC2 | As mesmas validações valem ao editar | R01 |
| F02-AC3 | Rascunho fica fora da vitrine e publicado aparece nela, com nome, data, local e preço | R02 |
| F02-AC4 | Cada evento tem página de gestão com URL própria, onde o dono edita e publica | R04 |
| F02-AC5 | Evento marcado como cancelado fica fora da vitrine e não pode ser editado nem publicado | R02, R11 |

### F03. Núcleo de venda e gateway
- **Provê:** compra de um ingresso com garantia de lotação, ingresso com código e status, cálculo de vagas, gateway simulado e aplicação assíncrona da resposta.
- **Consome:** F01 (banco, configuração, usuários) e F02 (evento, trava de evento, estado à venda, edição).

| ID | Critério de aceite | Regras |
|---|---|---|
| F03-AC1 | A compra cria um único ingresso pendente, com código único e o preço vigente, e retorna sem esperar o gateway | R06, R09 |
| F03-AC2 | Pendentes e confirmados ocupam vaga; sem vaga, a compra é recusada como `sold_out` e nenhum ingresso é criado | R05, R07 |
| F03-AC3 | 30 compras simultâneas em um evento de lotação 5 resultam em exatamente 5 vendas e 25 recusas, em eventos novos e repetidas vezes, inclusive vindas de processos diferentes | R07 |
| F03-AC4 | O gateway responde conforme o final do cartão, com 2 a 5 s ou 30 a 40 s no modo padrão; aprovação confirma, recusa libera a vaga | R08 |
| F03-AC5 | Cartão sem 16 dígitos é rejeitado antes de criar o ingresso | R06 |
| F03-AC6 | Uma resposta do gateway só altera ingresso pendente, e sobrevive ao reinício da aplicação | R08, R11 |

### F04. Compra na vitrine e Meus ingressos
- **Provê:** canal de venda web e a visão do participante sobre os seus ingressos.
- **Consome:** F01 (sessão do participante), F02 (vitrine e página do evento), F03 (compra, vagas e status).

| ID | Critério de aceite | Regras |
|---|---|---|
| F04-AC1 | O participante compra um ingresso na vitrine e o vê em "Meus ingressos" com evento, status e código | R06, R09 |
| F04-AC2 | Sem vaga, a página do evento exibe `Ingressos esgotados`, no lugar da compra e como resposta à tentativa | R07 |
| F04-AC3 | Visitante é levado a entrar para comprar; organizador não compra; cada participante vê só os próprios ingressos | R06, R09 |
| F04-AC4 | Cartão inválido mostra erro e não cria ingresso | R06 |

### F05. API de parceiros
- **Provê:** canal de venda por API, com contrato fixo.
- **Consome:** F01 (chave de parceiro configurada), F02 (eventos à venda), F03 (compra, vagas e consulta de ingresso).

| ID | Critério de aceite | Regras |
|---|---|---|
| F05-AC1 | Sem chave ou com chave inválida, as três rotas respondem 401 `unauthorized`, antes de qualquer outra validação | – |
| F05-AC2 | A listagem traz só eventos à venda, com `id`, `name`, `startsAt`, `priceCents` e `availableSeats` | R02, R05 |
| F05-AC3 | A compra responde 202 com `ticketId`, `code` e `status: pending` | R06 |
| F05-AC4 | Erros na ordem: 422 `invalid_request`, 404 `event_not_available`, 409 `sold_out` | R02, R07 |
| F05-AC5 | A consulta traz ingresso de qualquer canal com `ticketId`, `code`, `eventId`, `status` e `checkedIn`; inexistente responde 404 `ticket_not_found` | R09 |

### F06. Operação do evento: check-in e painel
- **Provê:** check-in por código e painel na página de gestão.
- **Consome:** F01 (guarda de organizador), F02 (página de gestão, posse do evento), F03 (ingressos, status, valor pago, vagas).

| ID | Critério de aceite | Regras |
|---|---|---|
| F06-AC1 | O check-in exibe a mensagem exata da primeira situação verdadeira, na ordem de R10 | R10 |
| F06-AC2 | Dois check-ins simultâneos do mesmo código liberam uma única entrada | R10 |
| F06-AC3 | O painel mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados conforme as definições de R12 | R05, R12 |
| F06-AC4 | A receita soma o valor pago em cada compra, não o preço atual | R03, R12 |

### F07. Cancelamento de evento
- **Provê:** cancelamento irreversível que alcança vitrine, API, ingressos, check-in e painel.
- **Consome:** F01 (guarda de organizador), F02 (ciclo de vida e trava do evento), F03 (ingressos e respostas do gateway), F04 (vitrine e Meus ingressos), F05 (listagem, compra e consulta), F06 (check-in e painel).

| ID | Critério de aceite | Regras |
|---|---|---|
| F07-AC1 | O dono cancela um evento publicado pela página de gestão; rascunho não pode ser cancelado; repetir o cancelamento não causa efeito novo | R04, R11 |
| F07-AC2 | Em até 10 s, confirmados ficam estornados (inclusive os que passaram pelo check-in) e pendentes ficam cancelados; recusados não mudam | R11 |
| F07-AC3 | Depois do cancelamento a página de gestão não oferece edição, publicação nem novo cancelamento, e as requisições diretas são rejeitadas | R11 |
| F07-AC4 | Cancelamento disputado com compras e respostas do gateway não deixa ingresso pendente nem confirmado | R07, R11 |

## 5. Grafo de dependências e waves

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F01 --> F04
  F02 --> F04
  F03 --> F04
  F01 --> F05
  F02 --> F05
  F03 --> F05
  F01 --> F06
  F02 --> F06
  F03 --> F06
  F01 --> F07
  F02 --> F07
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

| Wave | Features | Execução |
|---|---|---|
| 1 | F01 | sequencial |
| 2 | F02 | sequencial |
| 3 | F03 | sequencial |
| 4 | F04, F05, F06 | **paralela**, uma branch e uma worktree por feature |
| 5 | F07 | sequencial, com todos os consumidores já integrados |

F07 fica por último de propósito: o cancelamento só pode ser aprovado quando vitrine, API, check-in e painel existem para serem afetados por ele.

## 6. Critérios cross-feature

Há um critério ou mais para cada uma das 18 arestas do grafo.

| ID | Aresta | Critério | Regras |
|---|---|---|---|
| X-01-02 | F01 → F02 | Com a sessão de um organizador da seed é possível criar evento; o outro organizador não vê esse evento na lista, e o endereço direto responde 404 sem nenhum dado; participante recebe 403 e visitante vai para o login | R04, R13 |
| X-01-03 | F01 → F03 | Uma compra de participante fica ligada ao usuário criado em F01, e uma compra de parceiro existe sem usuário | R06, R09 |
| X-02-03a | F02 → F03 | O núcleo de venda recusa compra em rascunho e em evento cancelado e aceita em publicado | R02 |
| X-02-03b | F02 → F03 | Editar o evento para lotação menor que as vagas ocupadas é rejeitado; igual ou maior é aceito e muda as vagas disponíveis | R03, R05 |
| X-02-03c | F02 → F03 | Mudar o preço do evento altera o valor das compras seguintes e mantém o das anteriores | R03 |
| X-01-04 | F01 → F04 | Uma conta recém-criada pela interface compra e vê o ingresso em "Meus ingressos"; outra conta não o vê | R06, R09 |
| X-02-04 | F02 → F04 | Um evento recém-publicado na gestão aparece na vitrine e pode ser comprado; um rascunho não tem página de compra acessível | R02, R06 |
| X-03-04 | F03 → F04 | O ingresso comprado na vitrine aparece pendente e, em até 5 s com final 0001, confirmado; com final 0002, recusado e com a vaga devolvida à vitrine | R05, R08, R09 |
| X-01-05 | F01 → F05 | A chave de parceiro da configuração padrão autentica a API sem nenhum outro passo | – |
| X-02-05 | F02 → F05 | Publicar na gestão faz o evento entrar na listagem com nome, data, preço e vagas do cadastro; rascunho não entra e responde 404 à compra | R02 |
| X-03-05 | F03 → F05 | `availableSeats` cai na compra pendente e volta na recusa; 30 compras simultâneas em lotação 5 dão 5 respostas 202 e 25 respostas 409 | R05, R07, R08 |
| X-01-06 | F01 → F06 | Só o organizador dono vê o painel e faz check-in; outro organizador recebe 404, participante 403 e visitante vai para o login, sem dados do evento | R10, R13 |
| X-02-06 | F02 → F06 | O painel e o check-in ficam na página de gestão do evento, e o código de ingresso de outro evento resulta em `Ingresso inválido para este evento` | R04, R10 |
| X-03-06 | F03 → F06 | Compras dos dois canais, em todos os status, aparecem nos números do painel; com dois preços, a receita soma o valor pago em cada uma | R03, R05, R12 |
| X-01-07 | F01 → F07 | Só o organizador dono cancela; outro organizador, participante e visitante não alteram o evento | R11, R13 |
| X-02-07 | F02 → F07 | O evento cancelado sai da vitrine, e edição e publicação são rejeitadas | R02, R11 |
| X-03-07 | F03 → F07 | Uma resposta do gateway que chega depois do cancelamento, aprovando ou recusando, não muda o status `cancelled` nem `refunded` | R11 |
| X-04-07 | F04 → F07 | "Meus ingressos" mostra estornado ou cancelado após o cancelamento, e a compra pela página do evento deixa de existir | R09, R11 |
| X-05-07 | F05 → F07 | Após o cancelamento o evento sai da listagem, a compra responde 404 `event_not_available` e a consulta dos ingressos traz `refunded` e `cancelled` | R02, R11 |
| X-06-07 | F06 → F07 | Após o cancelamento, o check-in de um ingresso do evento resulta em `Evento cancelado`, e o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e os estornados | R05, R10, R11, R12 |

## 7. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto e recuperação de senha.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência pelo participante.
- Atualização em tempo real: recarregar a página basta.
- Fusos diferentes: o produto usa o horário de Brasília (UTC−03:00).

## 8. Decisões de produto onde o brief silencia

- Evento publicado cuja data já passou continua à venda até ser cancelado, porque R02 só condiciona a venda a publicado e não cancelado.
- O organizador não compra ingressos com a conta de organizador.
- O código digitado no check-in ignora espaços nas pontas e diferença entre maiúsculas e minúsculas.
