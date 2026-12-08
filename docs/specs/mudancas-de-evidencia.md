# Mudanças de evidência no histórico

Uma nova evidência pode indicar que a verificação foi refeita, mesmo que
o status manual continue igual. O histórico informa a contagem, sem
incluir o texto da evidência no relatório.

- Conta uma mudança por par de avaliações consecutivas se o mesmo ID
  estiver presente nas duas e o texto da evidência for diferente.
- Inclusão, remoção ou reaparição após lacuna não contam como mudança.
- As contagens de status, melhorias e regressões não mudam. O sinal não
  implica aprovação, severidade ou conformidade.
- O JSON inclui `mudancasDeEvidencia` por critério. O Markdown mostra a
  contagem ao lado da trajetória somente quando ela for positiva.

Verificação: `npm test`; consultar o histórico JSON e Markdown pela CLI
com avaliações fictícias que mudem só a evidência.
