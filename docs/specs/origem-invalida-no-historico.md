# Diagnóstico de entrada inválida no histórico

Ao gerar histórico, erros de leitura, JSON ou validação indicam
`Historico, entrada N` para arquivo da lista `--history` (posição
a partir de 1, na ordem informada) ou `Avaliacao atual` para a entrada
principal. Filtros não se aplicam ao histórico. O diagnóstico informa a
causa sem incluir caminhos, conteúdo ou stack trace.

Não emitir relatório parcial, alterar arquivos ou mudar a saída de sucesso.
Corrigida a entrada indicada, o histórico volta a ser gerado na ordem
informada, sujeito às regras de página e datas já existentes.
