# Engenharia reversa e estudo — Checklist de Acessibilidade

## Objetivo e fluxo

Registro e comparação de verificações manuais de acessibilidade. A CLI valida as entradas e apresenta diagnósticos sem reproduzir conteúdo ou caminhos dos arquivos. Adapta o relatório ao conjunto de regras e usa analytics.ts e compare.ts para análises. history.ts e remediation.ts organizam histórico e próximos itens de trabalho.

**Tecnologias identificadas** · TypeScript, Node.js.

**Revisão de referência** · `08a768470c4b`.

## Mapa do código

| Caminho | Papel de leitura | Símbolos selecionados |
| --- | --- | --- |
| [src/analytics.ts](../src/analytics.ts) | Implementação | `FilterOptions`, `FilterResult`, `AssessmentSummary`, `QualityFinding`, `CategorySummary`, `normalized`, `assertInteger`, `filterChecks`, `summarizeAssessment` |
| [src/cli.ts](../src/cli.ts) | Ponto de leitura para entrada ou composição | `parseInteger`, `readAssessment`, `readAssessmentSafe`, `main` |
| [src/compare.ts](../src/compare.ts) | Implementação | `CheckChange`, `Comparison`, `kind`, `compareAssessments`, `md`, `renderComparisonMarkdown` |
| [src/history.ts](../src/history.ts) | Implementação | `HistorySnapshot`, `HistoryItem`, `HistoryRegression`, `History`, `buildHistory`, `md`, `renderHistoryMarkdown` |
| [src/remediation.ts](../src/remediation.ts) | Implementação | `RemediationTask`, `RemediationPlan`, `ReviewChange`, `category`, `buildRemediationPlan`, `md`, `renderRemediationMarkdown`, `applyReview`, `pendingByCategory` |
| [src/report.ts](../src/report.ts) | Implementação | `Check`, `Assessment`, `record`, `requiredText`, `validateAssessment`, `escapeMarkdown`, `renderMarkdown` |

## Configuração e referências

Ambiente e dependências: [package.json](../package.json).

Referências existentes: [docs/GUIA_DE_VALIDACAO.md](GUIA_DE_VALIDACAO.md).

## Roteiro de estudo e desenvolvimento

1. Comece pelo fluxo descrito acima e localize seus pontos de entrada no mapa. Acompanhe uma entrada válida até a transformação ou a resposta.
2. Abra um teste relacionado ao fluxo e descreva qual regra ele protege. Compare o tratamento esperado para entradas válidas, inválidas e nos limites.
3. Ao adicionar uma regra, determine qual módulo controla o dado e cubra o caso nesse nível. Em seguida, confira o efeito no comando, na API ou na interface de entrada.

**Pergunta de entrevista**

Por que um checklist de avaliação manual não basta para declarar conformidade de uma aplicação?

## Testes versionados

Arquivos para começar a leitura dos cenários de teste: [tests/analytics.test.cjs](../tests/analytics.test.cjs), [tests/cli.test.cjs](../tests/cli.test.cjs), [tests/compare.test.cjs](../tests/compare.test.cjs), [tests/history.test.cjs](../tests/history.test.cjs), [tests/remediation.test.cjs](../tests/remediation.test.cjs), [tests/report.test.cjs](../tests/report.test.cjs), [tests/workflow.test.cjs](../tests/workflow.test.cjs).

Os comandos e versões de runtime usados no CI ficam em [.github/workflows/ci.yml](../.github/workflows/ci.yml).

[Voltar ao README](../README.md).
