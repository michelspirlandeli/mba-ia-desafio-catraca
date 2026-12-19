# F01: contrato

**Pré-requisitos:** Docker e Node LTS; nenhuma dependência instalada no host. Projeto `catraca-eval-f01`, porta `3201`. `$WEB=http://localhost:3201`.

| Item | Como verificar | Esperado |
|---|---|---|
| C01 | Em um `git clone` novo, sem `node_modules` nem `.env`, rodar `npm run up` | Sai com 0; `GET $WEB/` responde 200 sem outro passo |
| C02 | `npm run down`; consultar a porta e `docker ps` do projeto | Porta não responde; nenhum contêiner do projeto |
| C03 | `npm run up` de novo, sem apagar o volume | Sai com 0; as três contas da seed entram |
| C04 | Rodar a seed mais duas vezes no contêiner e contar usuários no banco | Sai com 0; exatamente 2 organizadores e 1 participante da seed |
| C05 | `POST /cadastro` com conta nova; `GET /`; `POST /sair`; `GET /`; `POST /entrar` | Entra ao cadastrar, sai de fato (o cookie antigo não vale mais) e entra de novo |
| C06 | Cadastro com e-mail repetido (variando maiúsculas); entrada com senha errada e com e-mail inexistente; campos vazios | 409, 401 (mesma mensagem nos dois), 422; nenhum 500 |
| C07 | `POST /cadastro` com `role=organizer` | Conta criada como participante; `/organizador` responde 403 |
| C08 | `GET /organizador` sem sessão, como participante e como organizador A | 303 para `/entrar`; 403; 200 |
| C09 | `npm run gates` no commit avaliado | Sai com 0, mostra tipos, lint e testes, e não deixa contêiner |
| C10 | Em uma cópia descartável: introduzir erro de tipo, depois de lint, depois um teste que falha, rodando os gates a cada vez | Código diferente de 0 nos três casos |
| C11 | Cadastrar nome `<script>alert(1)</script>` e ver a página | O nome aparece escapado |

## Mapeamento

| Critério | Itens |
|---|---|
| F01-AC1 | C01, C02, C03 |
| F01-AC2 | C03, C04 |
| F01-AC3 | C05, C06, C11 |
| F01-AC4 | C07 |
| F01-AC5 | C08 |
| F01-AC6 | C09, C10 |
