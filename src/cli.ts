import { renderMarkdown, validateAssessment, Status } from "./report";
import { FilterOptions, filterChecks, renderCsv, renderSummaryJson } from "./analytics";
import { compareAssessments, renderComparisonMarkdown } from "./compare";
import { buildHistory, renderHistoryMarkdown } from "./history";
import { buildRemediationPlan, renderRemediationMarkdown } from "./remediation";

declare const require: (name: string) => any;
declare const process: {
  argv: string[];
  stdout: { write(value: string): void };
  stderr: { write(value: string): void };
  exitCode: number;
};
const fs = require("node:fs");
const MAX_INPUT_BYTES = 1_000_000;

function parseInteger(value: string, name: string): number {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) throw new Error(name + " deve ser inteiro nao negativo");
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error(name + " fora do intervalo seguro");
  return number;
}
function readBounded(fd: number): Uint8Array {
  const buffer = new Uint8Array(MAX_INPUT_BYTES + 1);
  let length = 0;
  while (length < buffer.length) {
    const count = fs.readSync(fd, buffer, length, buffer.length - length, null);
    if (!count) break;
    length += count;
  }
  return buffer.subarray(0, length);
}

function readAssessment(path: string, fromStdin = false) {
  let data: Uint8Array;
  if (fromStdin) {
    data = readBounded(0);
  } else {
    // Check the opened descriptor, not just the path; never buffer beyond 1 MB + 1.
    if (!fs.lstatSync(path).isFile()) throw new Error("arquivo de avaliacao deve ser regular");
    const fd = fs.openSync(path, fs.constants.O_RDONLY |
      (fs.constants.O_NONBLOCK ?? 0) | (fs.constants.O_NOFOLLOW ?? 0));
    try {
      const metadata = fs.fstatSync(fd);
      if (!metadata.isFile()) throw new Error("arquivo de avaliacao deve ser regular");
      if (metadata.size > MAX_INPUT_BYTES) throw new Error("arquivo excede limite de 1 MB");
      data = readBounded(fd);
    } finally {
      fs.closeSync(fd);
    }
  }
  // Recheck after read in case a writer changed the file between operations.
  if (data.length > MAX_INPUT_BYTES) throw new Error("arquivo excede limite de 1 MB");
  // Buffer.toString("utf8") replaces malformed byte sequences with U+FFFD.
  // A strict decoder rejects corruption rather than silently changing evidence.
  const json = new TextDecoder("utf-8", { fatal: true }).decode(data);
  return validateAssessment(JSON.parse(json) as unknown, false);
}
// Node's parser and filesystem errors may contain document contents or file paths.
// Label the source without repeating its private details in terminal or CI logs.
function readAssessmentSafe(path: string, label: string, fromStdin = false) {
  try {
    return readAssessment(path, fromStdin);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const code = "code" in error ? error.code : undefined;
    const detail = error instanceof SyntaxError ? "JSON invalido"
      : code === "ERR_ENCODING_INVALID_ENCODED_DATA" ? "UTF-8 invalido"
      : typeof code === "string" ? "falha de leitura (" + code + ")"
      : error.message;
    throw new Error(label + ": " + detail);
  }
}

function main(): void {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0].startsWith("--")) {
    throw new Error("Uso: node dist/cli.js arquivo.json|- [--format=markdown|csv|json|plan|totals] [--status=pendente] [--query=texto] [--category=nome] [--evidence=present|missing] [--sort=id|titulo|status] [--offset=0] [--limit=100] [--compare=anterior.json] ou node dist/cli.js arquivo.json|- --fail-on-pending");
  }
  if (args.slice(1).includes("--fail-on-pending")) {
    if (args.length !== 2) throw new Error("--fail-on-pending nao aceita filtros ou outros modos");
    const assessment = readAssessmentSafe(args[0], "Avaliacao", args[0] === "-");
    if (assessment.itens.some((item) => item.status === "pendente")) process.exitCode = 1;
    return;
  }
  const options: FilterOptions = {};
  let format = "markdown";
  let comparePath: string | undefined;
  let historyPaths: string | undefined;
  const seen = new Set<string>();
  for (const arg of args.slice(1)) {
    const match = /^--([a-z]+)=(.*)$/.exec(arg);
    if (!match) throw new Error("opcao invalida");
    const [, name, value] = match;
    if (seen.has(name)) throw new Error("opcao duplicada: " + name);
    seen.add(name);
    switch (name) {
      case "format":
        if (!["markdown", "csv", "json", "plan", "totals"].includes(value)) throw new Error("formato invalido");
        format = value;
        break;
      case "status":
        if (!["aprovado", "pendente", "nao_aplicavel"].includes(value)) throw new Error("status invalido");
        options.status = value as Status;
        break;
      case "query": options.query = value; break;
      case "category": options.category = value; break;
      case "evidence":
        if (value !== "present" && value !== "missing") throw new Error("filtro de evidencia invalido");
        options.evidence = value;
        break;
      case "sort":
        if (!["id", "titulo", "status"].includes(value)) throw new Error("ordenacao invalida");
        options.sort = value as FilterOptions["sort"];
        break;
      case "direction":
        if (!["asc", "desc"].includes(value)) throw new Error("direcao invalida");
        options.direction = value as FilterOptions["direction"];
        break;
      case "offset": options.offset = parseInteger(value, name); break;
      case "limit": options.limit = parseInteger(value, name); break;
      case "history":
        if (!value) throw new Error("lista de historico vazia");
        historyPaths = value;
        break;
      case "compare":
        if (!value) throw new Error("caminho de comparacao vazio");
        comparePath = value;
        break;
      default: throw new Error("opcao desconhecida");
    }
  }
  if (comparePath !== undefined && historyPaths !== undefined) {
    throw new Error("comparacao e historico nao podem ser combinados");
  }
  if (historyPaths !== undefined) {
    if (Object.keys(options).length || !["markdown", "json"].includes(format)) {
      throw new Error("historico aceita apenas markdown ou json sem filtros");
    }
    const paths = historyPaths.split(",");
    if (paths.length < 1 || paths.length > 51 || paths.some((path) => !path.trim())) {
      throw new Error("historico exige entre 1 e 51 arquivos anteriores");
    }
    const current = readAssessmentSafe(args[0], "Avaliacao atual", args[0] === "-");
    const previous = paths.map((path, index) =>
      readAssessmentSafe(path.trim(), "Historico, entrada " + (index + 1)));
    const history = buildHistory([...previous, current]);
    process.stdout.write(format === "json"
      ? JSON.stringify(history, null, 2) + "\n"
      : renderHistoryMarkdown(history));
    return;
  }
  if (comparePath !== undefined) {
    if (Object.keys(options).length || !["markdown", "json"].includes(format)) {
      throw new Error("comparacao nao aceita filtros e requer markdown ou json");
    }
    const assessment = readAssessmentSafe(args[0], "Avaliacao atual", args[0] === "-");
    const comparison = compareAssessments(readAssessmentSafe(comparePath, "Avaliacao anterior"), assessment);
    process.stdout.write(format === "json"
      ? JSON.stringify(comparison, null, 2) + "\n"
      : renderComparisonMarkdown(comparison));
    return;
  }
  const assessment = readAssessmentSafe(args[0], "Avaliacao", args[0] === "-");
  if (format === "json") {
    process.stdout.write(renderSummaryJson(assessment, options));
    return;
  }
  if (format === "plan") {
    const pending = { ...assessment, itens: assessment.itens.filter((item) => item.status === "pendente") };
    const selected = filterChecks(pending, options);
    process.stdout.write(renderRemediationMarkdown(
      buildRemediationPlan({ ...pending, itens: selected.itens })));
    return;
  }
  const selected = filterChecks(assessment, options);
  if (format === "totals") {
    process.stdout.write(JSON.stringify({ total: selected.total }) + "\n");
  } else if (format === "csv") {
    process.stdout.write(renderCsv(assessment, selected.itens));
  } else {
    process.stdout.write(renderMarkdown({ ...assessment, itens: selected.itens }));
  }
}
try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write("Erro: " + message + "\n");
  process.exitCode = 2;
}
