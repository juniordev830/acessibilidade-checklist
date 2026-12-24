# Candidato interno 0.1.1

A CLI executa em Node.js 22+, sem bibliotecas de execução externas ao
Node. TypeScript 5.9.3 (Apache-2.0) é usado somente na compilação; não
incluímos o compilador, dependências instaladas ou o próprio Node.
O código autoral não tem licença declarada; este pacote é para validação
interna pelo titular, não autoriza distribuição comercial.

No clone, compile e execute os testes antes de gerar o pacote:

```sh
npm install --ignore-scripts
npm test
python3 scripts/package_candidate.py /tmp/checklist-candidato.zip
python3 scripts/test_candidate.py
python3 scripts/benchmark.py
```

O ZIP inclui fontes e JavaScript compilado, testes, exemplos fictícios e
manifesto SHA-256. Metadados e ordem são fixos; o destino deve ser novo.
O verificador gera dois candidatos iguais, confere o manifesto e usa o
JavaScript extraído sem instalar dependências. No pacote extraído:

```sh
node dist/cli.js examples/avaliacao-manual.json --format=totals
node dist/cli.js examples/avaliacao-manual.json --fail-on-pending
```

O segundo comando retorna 1 se houver pendências; não é uma certificação.
O benchmark mede inicialização do processo Node, validação, filtros e
contagem de 10, 50 e 100 itens fictícios, cinco amostras após aquecimento.
Não promete desempenho universal.

A CLI lê arquivos locais, não modifica avaliações ou transmite dados.
Use diretórios confiáveis, mantenha cópias privadas das avaliações e
revise relatórios detalhados antes de compartilhar. Links simbólicos
finais são rejeitados; não há sandbox contra diretórios ancestrais hostis.
Para reverter, use os fontes ou o candidato anterior, preservando os JSONs;
não há mudança de esquema ou estado persistido pela CLI.
