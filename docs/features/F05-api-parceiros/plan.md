# F05: plano

1. **Plugin e chave.** Prefixo, autenticação antes do corpo, erros em JSON. Testes de 401 nas três rotas, inclusive com corpo inválido.
2. **Consultas.** Listagem e ingresso, com os campos exatos. Testes com ingressos dos dois canais.
3. **Compra.** Ordem dos erros, com um teste por fronteira (422 antes de 404, 404 antes de 409).
4. **Encontros.** Publicação refletida na listagem, vagas caindo e voltando, rajada de 30 por HTTP em vários eventos novos.
