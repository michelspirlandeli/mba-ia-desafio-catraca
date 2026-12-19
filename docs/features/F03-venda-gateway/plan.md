# F03: plano

1. **Dados e gateway.** Migração 003, `simulateCharge`, códigos, rótulos. Testes das faixas de tempo e dos finais de cartão.
2. **Compra.** `purchaseTicket` e contagem de vagas. Testes de rascunho, cancelado, esgotado e cartão inválido; rajada de 30 em lotação 5, em pelo menos 10 eventos novos, conferindo as linhas no banco.
3. **Resposta assíncrona.** `settleDuePayments`, laço, início e parada em `server.ts`. Testes: aprova, recusa e libera vaga, ingresso já cancelado não muda, execução concorrente não liquida duas vezes.
4. **Encontro com F02.** Lotação mínima em `updateEvent`, preço por compra, vagas na vitrine. Testes, inclusive reduzir a lotação em disputa com compras.
5. **Linha de comando.** `buy`, `show`, `burst`.
