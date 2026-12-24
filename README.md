# Checklist de Acessibilidade

**Navegação** · [Recursos](#recursos) · [Limite de entrada](#limite-de-entrada) · [Executar](#executar) · [Código e estudo](docs/ENGENHARIA_REVERSA.md)

Ferramenta local em **TypeScript** para documentar verificacoes **manuais** de acessibilidade. Valida entradas, organiza evidencias, compara revisoes e exporta relatorios sem transmitir dados a servicos externos.

## Mapa de arquitetura

<!-- mapa-arquitetura: referencia-2026-12-17 -->

A CLI lê avaliações registradas manualmente. O projeto organiza as evidências, mas não faz auditoria automática de páginas.

```mermaid
flowchart TD
  subgraph APP["Componentes do projeto"]
    CLI("Comandos, leitura limitada e erros privados<br/>src/cli.ts")
    R("Validação e Markdown<br/>src/report.ts")
    A("Filtros e exportações<br/>src/analytics.ts")
    C("Comparação de avaliações<br/>src/compare.ts")
    H("Histórico e regressões<br/>src/history.ts")
    P("Plano de correção<br/>src/remediation.ts")
    CLI -->|"valida e formata"| R
    CLI -->|"filtra e resume"| A
    CLI -->|"compara evidências"| C
    CLI -->|"consolida avaliações"| H
    CLI -->|"prioriza pendências"| P
  end
  classDef card fill:#f1f3ff,stroke:#8b80ad,color:#222440;
  class CLI,R,A,C,H,P card;
  style APP fill:#e4e8fb,stroke:#9b8cba,color:#232642;
```

Código: [`src/cli.ts`](src/cli.ts) · [`src/report.ts`](src/report.ts) · [`src/analytics.ts`](src/analytics.ts) · [`src/compare.ts`](src/compare.ts) · [`src/history.ts`](src/history.ts) · [`src/remediation.ts`](src/remediation.ts).

## Recursos

- Cadastro de pagina, data, verificacoes com IDs unicos, status e evidencia.
- Validacao de datas reais, tamanho dos campos e limite de 100 verificacoes por avaliacao.
- Exportacao Markdown com escape de caracteres de formatacao.
- Exportacao CSV RFC4180 com protecao contra interpretacao de formulas por planilhas.
- Relatorio JSON com indicadores globais, agrupamento por prefixo do ID, paginacao e alertas de qualidade.
- Busca por texto sem diferenciar acentos e maiusculas, filtro por estado, ordenacao e paginacao.
- Comparacao de duas avaliacoes da **mesma pagina**: melhorias, regressoes, mudancas de aplicabilidade, inclusoes e exclusoes.
- Diagnostico de evidencias ausentes/curtas e titulos possivelmente duplicados.
- Testes automatizados Node.js e compilacao TypeScript estrita.

## Limite de entrada

A interface de linha de comando aceita apenas arquivos JSON regulares com até **1 MB**
(1.000.000 bytes) por avaliação. Entradas maiores são rejeitadas antes da análise
para reduzir consumo de memória. A leitura é limitada no descritor aberto; links simbólicos finais e arquivos não regulares são recusados. Use diretórios sob seu controle. O arquivo deve usar UTF-8 válido; bytes inválidos
são rejeitados para não modificar silenciosamente os textos de evidências.
Escapes JSON que representam apenas metade de um caractere Unicode também são
rejeitados; acentos e emojis válidos são preservados. UTF-8 com BOM é aceito. O limite também se aplica aos arquivos usados
em comparações e históricos.

Os diagnósticos de leitura e validação da CLI não incluem trechos do JSON,
caminhos dos arquivos nem IDs dos itens inválidos. Em vez disso, indicam a
origem (avaliação atual, anterior ou posição no histórico), o tipo de falha
e, quando disponível, o número do item. Isso vale também para `--format=totals`
e `--fail-on-pending` em pipelines. Os relatórios detalhados, quando solicitados,
continuam exibindo os dados documentados de uma avaliação válida.
Opções inválidas ou desconhecidas também não repetem os argumentos recebidos.

## Executar

Requer Node.js 22+ e npm. Dados de exemplo ficticios:

```bash
npm install
npm test
node dist/cli.js examples/avaliacao.json
node dist/cli.js examples/avaliacao.json --format=csv > checklist.csv
node dist/cli.js examples/avaliacao.json --format=json --status=pendente --limit=20 > pendencias.json
node dist/cli.js examples/avaliacao.json --query=teclado --sort=titulo --direction=desc
node dist/cli.js atual.json --compare=anterior.json > evolucao.md
node dist/cli.js atual.json --compare=anterior.json --format=json > evolucao.json
```

Opcoes: `--format=markdown|csv|json|plan|totals`, `--status=aprovado|pendente|nao_aplicavel`, `--query=texto`, `--sort=id|titulo|status`, `--direction=asc|desc` (ordem crescente ou decrescente), `--offset=N`, `--limit=N` (1 a 100), `--compare=arquivo.json`. O formato padrao e Markdown. Comparações aceitam Markdown (padrão) ou JSON, sem filtros. Opções incompatíveis são rejeitadas antes de abrir os arquivos ou consumir a entrada padrão.

Para validar o primeiro incremento do checklist de ponta a ponta, use a
[avaliação manual fictícia](examples/avaliacao-manual.json) com teclado, rótulos
e contraste. O Markdown conserva os estados registrados e as evidências;
a saída `totals` conta pendências sem mostrar os dados:

```bash
node dist/cli.js examples/avaliacao-manual.json
node dist/cli.js examples/avaliacao-manual.json --format=totals --status=pendente
```

O segundo comando retorna `{"total":2}`. As observações do exemplo são
sintéticas, não medições de uma página real nem prova de conformidade WCAG.

O campo `id` pode usar prefixos como `form:rotulos` e `midia:legendas` para agrupar criterios. IDs precisam permanecer estaveis entre revisoes para comparacoes confiaveis.

Use `--category=form` para filtrar pelo prefixo antes de `:` ou `/`, sem
distinguir maiúsculas e acentos. IDs sem prefixo ficam na categoria `geral`.
O filtro pode ser combinado com status e busca e é aplicado antes da paginação.

Use `--evidence=missing` para localizar itens sem evidência (inclusive campos
contendo só espaços) ou `--evidence=present` para selecionar itens com evidência.
O filtro combina com status, busca e categoria antes da paginação e vale
também no plano de correção, sem alterar a avaliação original.

Para compartilhar só a contagem de itens que correspondem aos filtros, use
`node dist/cli.js examples/avaliacao.json --format=totals --status=pendente`.
A saída é um JSON com apenas `total`, calculado antes da paginação, sem URL,
data, nomes dos itens ou evidências. Não combina com comparação ou histórico.

### Conferir se ainda há pendências em um script

`node dist/cli.js examples/avaliacao.json --fail-on-pending` retorna código
**1** porque o exemplo tem uma pendência. Sem pendências, retorna **0**; se
a entrada for inválida, retorna **2** com diagnóstico em stderr. Não imprime
relatório, não altera o arquivo e não aceita outros modos ou filtros. O
comando apenas confere a avaliação registrada, não certifica acessibilidade.

## Interpretacao responsavel

**Nao e um validador automatico de WCAG nem certificacao de conformidade.** Os resultados dependem de revisoes manuais qualificadas. A taxa de aprovacao considera apenas itens aplicaveis; quando nenhum e aplicavel, retorna `null`. Evidencias vazias geram alertas de qualidade, nao aprovacao automatica.

A comparacao exige mesma URL e data anterior nao posterior a data atual. O relatório de comparação em Markdown sinaliza mudanças de título e evidência separadamente, mesmo quando o status não muda. O JSON de comparação inclui contagens por tipo em `resumo` e a lista de mudanças em `alteracoes`. Ele indica se a evidência mudou, mas não inclui o texto dela. Um item removido e reportado como removido, nao como melhoria. Mudancas envolvendo `nao_aplicavel` sao classificadas separadamente.

Os arquivos sao processados localmente. **Nao armazene dados sensiveis em repositorios publicos.** A exportacao CSV evita interpretacao de formulas por planilhas, mas nao substitui controles de seguranca da ferramenta de destino.

## Proximos passos

Interface web, armazenamento editavel, trilha de revisoes assinada e mapeamento assistido de criterios WCAG podem ser implementados em evolucoes futuras.

## Planejamento de correcoes e historico

O formato `plan` gera um backlog de itens pendentes com checkboxes e instrucoes para coleta de evidencia, sem inventar severidade ou estimativa de esforco. No plano, `--offset` e `--limit` paginam somente as pendências que correspondem aos filtros:

```bash
node dist/cli.js examples/avaliacao.json --format=plan > plano.md
```

Para analisar uma serie temporal da mesma pagina, forneca arquivos anteriores em ordem cronologica e o arquivo atual como primeiro argumento:

```bash
node dist/cli.js atual.json --history=anterior1.json,anterior2.json > historico.md
node dist/cli.js atual.json --history=anterior1.json,anterior2.json --format=json > historico.json
```

O historico aceita entre 2 e 52 avaliacoes, datas estritamente crescentes e a mesma pagina. Relata transicoes por criterio e regressoes, sem considerar itens excluidos como melhorias. Nao infere resultados de testes de acessibilidade; apenas compara evidencias registradas manualmente.

A trajetória mostra quantas vezes a evidência de cada critério mudou entre
avaliações consecutivas que contêm o mesmo ID. É uma contagem separada:
não muda o status, não conta ausências e não inclui o texto da evidência.
O JSON inclui `mudancasDeEvidencia`; o Markdown mostra apenas contagens
positivas. Veja os [critérios](docs/specs/mudancas-de-evidencia.md).

## Documentação de desenvolvimento

O [guia de validação e evolução](docs/GUIA_DE_VALIDACAO.md) registra o estado atual, os testes e os próximos incrementos deste projeto.

As comparações validam novamente a unicidade dos IDs dos dois snapshots no momento da análise. Isso evita que alterações feitas em memória depois do carregamento escondam verificações duplicadas.

Snapshots comparados precisam continuar com entre 1 e 100 verificações e IDs textuais preenchidos. Isso reforça a validação contra alterações manuais em objetos já carregados, antes de gerar o resumo de evolução.

## Código e roteiro de estudo

Por que um checklist de avaliação manual não basta para declarar conformidade de uma aplicação? O [guia de engenharia reversa](docs/ENGENHARIA_REVERSA.md) reúne o mapa dos módulos e uma pergunta técnica baseada no projeto.

Mantido por [João Junior](https://github.com/juniordev830).

## Candidato interno versionado

Veja o [guia do candidato 0.1.1](docs/CANDIDATO.md) para gerar um ZIP
reproduzível, testar o JavaScript extraído sem instalar dependências e medir
a CLI. A licença autoral permanece pendente; não é distribuição comercial.
