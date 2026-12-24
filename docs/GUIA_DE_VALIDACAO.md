# Plano de validação de acessibilidade

O utilitário TypeScript registra avaliações **manuais** de acessibilidade e produz relatórios. Ele não substitui auditoria automatizada, leitor de tela ou teste com pessoas com deficiência.

## Módulos

- `src/cli.ts`: entrada de dados e comandos.
- `src/report.ts`: relatório.
- `src/analytics.ts`: indicadores.
- `src/compare.ts`: comparação de avaliações.
- `src/remediation.ts`: priorização de correções.
- `src/history.ts`: histórico local.

## Reproduzir

Usar os scripts de `package.json` com Node.js 22+, especialmente `npm test`, e validar saída Markdown, JSON e CSV com avaliações fictícias.

## Matriz mínima

- IDs duplicados, data inválida, mais de 100 verificações e evidência vazia.
- Regressão entre avaliações da mesma página, sem comparar páginas diferentes.
- Unicode, CSV injection, Markdown malicioso e escape correto de conteúdo.
- Ordenação e paginação com zero, um e muitos resultados.
- Entradas inválidas por arquivo ou stdin: código 2 e stdout vazio; diagnósticos
  de erros de leitura/validação não repetem conteúdo, caminho ou ID do item.
  Comparação e histórico indicam a origem sem divulgar o caminho.

## Próxima entrega

O exemplo `examples/avaliacao-manual.json` permite conferir teclado, rótulos
e contraste com registros fictícios. Execute a CLI em Markdown e com
`--format=totals --status=pendente`; espere evidências e estados preservados
no primeiro relatório e somente duas pendências no segundo. Teste a
interpretação de resultados em revisões manuais reais antes de afirmar conformidade.
Mapeamento assistido de critérios WCAG, uma interface de edição e persistência
continuam possíveis evoluções, não recursos já entregues.
