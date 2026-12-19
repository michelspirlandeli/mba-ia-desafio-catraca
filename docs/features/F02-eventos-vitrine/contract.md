# F02: contrato

**Pré-requisitos:** projeto `catraca-eval-f02`, porta `3202`, `npm run up`. Contas da seed. Acesso ao banco por `docker compose -p catraca-eval-f02 exec db psql`.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | Como A, criar evento válido (lotação 2, `100,00`, mês seguinte) | 303 para URL própria de gestão; estado rascunho; preço gravado 10000 |
| C02 | Criar com cada erro isolado: nome vazio, local vazio, lotação `0`, `-1`, `1.5`, `abc`, preço `0`, `-5`, `abc`, data de ontem, data vazia e `2027-02-30T10:00` | 422 em todos, com mensagem; nenhum evento criado |
| C03 | Repetir as validações de C02 em `/editar` | 422 em todos; dados intactos |
| C04 | Deslogado, abrir `/` e `/eventos/:id` com o evento em rascunho | Vitrine sem o evento; 404 |
| C05 | Publicar e repetir C04 | Vitrine com nome, data, local e preço; página 200 |
| C06 | Editar nome, preço e lotação do publicado | 303; gestão e vitrine refletem os novos valores |
| C07 | Como B: lista, `GET` da gestão do evento de A, `POST` de editar e publicar | Lista sem o evento; 404 nos três, sem nome nem números; dados intactos |
| C08 | Como participante e como visitante: as mesmas rotas de C07 | 403; 303 para `/entrar`; sem dados |
| C09 | Marcar `cancelled_at` no banco; abrir vitrine, página do evento e gestão; `POST` de editar e publicar | Fora da vitrine; 404; gestão sem formulário de edição; 409 nos dois; dados intactos |
| C10 | `GET` e `POST` com id inexistente, malformado e com `%00` | 404 (ou 400), nunca 500 |
| C11 | Nome do evento com HTML | Escapado na vitrine e na gestão |
| C12 | `npm run gates` | Sai com 0 |

## Mapeamento

| Critério | Itens |
|---|---|
| F02-AC1 | C01, C02, C12 |
| F02-AC2 | C03 |
| F02-AC3 | C04, C05, C11 |
| F02-AC4 | C01, C05, C06, C10 |
| F02-AC5 | C09 |
| X-01-02 | C01, C07, C08 |
