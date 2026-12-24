const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { mkdtempSync, readFileSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const sample = {
  pagina: "https://exemplo.local/portal",
  data: "2026-11-08",
  itens: [
    { id: "teclado", titulo: "Teclado", status: "aprovado", evidencia: "Foco visivel em todos os botoes" },
    { id: "rotulos", titulo: "Rotulos", status: "pendente", evidencia: "Campo sem label" },
  ],
};
function run(args, input) {
  return spawnSync(process.execPath, ["dist/cli.js", ...args], { encoding: "utf8", input });
}
function withFixtures(fn) {
  const dir = mkdtempSync(join(tmpdir(), "checklist-"));
  try {
    const now = join(dir, "atual.json");
    const old = join(dir, "anterior.json");
    writeFileSync(now, JSON.stringify(sample));
    writeFileSync(old, JSON.stringify({ ...sample, data: "2026-11-01",
      itens: sample.itens.map((x) => ({ ...x, status: "pendente" })) }));
    return fn(now, old);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
test("cli aceita uma avaliação no pipe e conserva o limite de bytes", () => withFixtures((now) => {
  const flags = ["--format=json", "--status=pendente"];
  const result = run(["-", ...flags], JSON.stringify(sample));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, run([now, ...flags]).stdout);
  const tooLarge = run(["-"], " ".repeat(1_000_001));
  assert.equal(tooLarge.status, 2);
  assert.match(tooLarge.stderr, /1 MB/);
}));
for (const sort of ["id", "titulo", "status"]) {
  test(`cli ordena ${sort} em ambas as direcoes antes de paginar`, () => withFixtures((now) => {
    const expected = sort === "status" ? ["teclado", "rotulos"] : ["rotulos", "teclado"];
    for (const direction of [undefined, "asc", "desc"]) {
      const args = [now, "--format=json", `--sort=${sort}`];
      if (direction) args.push(`--direction=${direction}`);
      const ordered = direction === "desc" ? [...expected].reverse() : expected;
      const result = run(args);
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).itens.map((item) => item.id), ordered);
      const page = run([...args, "--offset=1", "--limit=1"]);
      assert.equal(page.status, 0, page.stderr);
      assert.deepEqual(JSON.parse(page.stdout).itens.map((item) => item.id), ordered.slice(1));
    }
  }));
}
test("cli aplica direcao decrescente na ordenacao padrao", () => withFixtures((now) => {
  const result = run([now, "--format=json", "--direction=desc"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).itens.map((item) => item.id), ["teclado", "rotulos"]);
}));
for (const direction of ["", "DESC", "invalida"]) {
  test(`cli rejeita direcao invalida ${JSON.stringify(direction)}`, () => withFixtures((now) => {
    const result = run([now, `--direction=${direction}`]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /direcao invalida/);
  }));
}
test("cli rejeita direcao repetida", () => withFixtures((now) => {
  const result = run([now, "--direction=asc", "--direction=desc"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /opcao duplicada: direction/);
}));
for (const mode of ["compare", "history"]) {
  test(`cli rejeita direcao em modo ${mode}`, () => withFixtures((now, old) => {
    const result = run([now, `--${mode}=${old}`, "--direction=desc"]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, mode === "compare" ? /comparacao nao aceita/ : /historico aceita apenas/);
  }));
}
test("cli continua aceitando uso original em markdown", () => withFixtures((now) => {
  const result = run([now]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Checklist de acessibilidade/);
}));
test("cli exporta csv filtrado", () => withFixtures((now) => {
  const result = run([now, "--format=csv", "--status=pendente"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /rotulos/);
  assert.doesNotMatch(result.stdout, /teclado/);
}));
test("cli exporta json com resumo global", () => withFixtures((now) => {
  const result = run([now, "--format=json", "--limit=1"]);
  assert.equal(result.status, 0, result.stderr);
  const value = JSON.parse(result.stdout);
  assert.equal(value.resumo.total, 2);
  assert.equal(value.itens.length, 1);
}));
test("cli compara avaliacoes", () => withFixtures((now, old) => {
  const result = run([now, "--compare=" + old]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 melhorias/);
}));
test("cli distingue revisao no titulo de alteracao de status ou evidencia", () => withFixtures((now, old) => {
  writeFileSync(old, JSON.stringify({ ...sample, data: "2026-11-01" }));
  const items = sample.itens.map((x) => x.id === "teclado"
    ? { ...x, titulo: "Navegacao por teclado" }
    : { ...x, evidencia: "Rótulo ainda ausente" });
  writeFileSync(now, JSON.stringify({ ...sample, itens: items }));
  const result = run([now, "--compare=" + old]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.includes("| teclado | Navegacao por teclado | aprovado | aprovado | Status inalterado | Nao | Sim |"));
  assert.ok(result.stdout.includes("| rotulos | Rotulos | pendente | pendente | Status inalterado | Sim | Nao |"));
  assert.match(result.stdout, /2 sem mudanca de status/);
}));
test("cli rejeita formato invalido", () => withFixtures((now) => {
  const result = run([now, "--format=xml"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /formato invalido/);
}));
test("cli rejeita opcoes repetidas", () => withFixtures((now) => {
  const result = run([now, "--limit=1", "--limit=2"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /duplicada/);
}));
test("cli rejeita paginacao fracionaria", () => withFixtures((now) => {
  const result = run([now, "--offset=1.5"]);
  assert.equal(result.status, 2);
}));
test("cli rejeita comparacao com filtros", () => withFixtures((now, old) => {
  const result = run([now, "--compare=" + old, "--status=pendente"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /comparacao nao aceita/);
}));
test("cli rejeita arquivo maior que 1 MB antes de analisar JSON", () => withFixtures((now) => {
  writeFileSync(now, " ".repeat(1_000_001));
  const result = run([now]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /limite de 1 MB/);
}));

test("cli rejeita UTF-8 invalido em campo JSON sem alterar silenciosamente evidencias", () =>
    withFixtures((now) => {
  const raw = Buffer.from(JSON.stringify(sample), "utf8");
  const marker = Buffer.from("Rotulos", "utf8");
  const index = raw.indexOf(marker);
  assert.ok(index >= 0, "marcador de titulo presente");
  raw[index] = 0xff;
  writeFileSync(now, raw);
  const result = run([now]);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /encoded|UTF-8|utf-8/i);
}));

test("cli preserva titulos validos com acentos e aceita BOM UTF-8", () =>
    withFixtures((now) => {
  const accented = {
    ...sample,
    itens: sample.itens.map((item) => ({ ...item, titulo: "Rótulos e ações" })),
  };
  writeFileSync(now, Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(JSON.stringify(accented), "utf8"),
  ]));
  const result = run([now, "--format=json"]);
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.itens[0].titulo, "Rótulos e ações");
}));

test("cli rejeita caminho de diretorio como arquivo de avaliacao", () => withFixtures((now) => {
  const { dirname } = require("node:path");
  const result = run([dirname(now)]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /regular/);
}));

test("cli rejeita arquivo inexistente com codigo de erro", () => {
  const result = run(["/nao-existe/arquivo.json"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Erro:/);
});
test("cli rejeita parametro desconhecido", () => withFixtures((now) => {
  const result = run([now, "--danger=1"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /desconhecida/);
}));

test("cli filtra por categoria exata antes de paginar", () => {
  const dados = { ...sample, itens: [
    { ...sample.itens[0], id: "fórm:1" },
    { ...sample.itens[1], id: "Form/2" },
    { ...sample.itens[1], id: "formulario:3" },
    { ...sample.itens[1], id: "teclado" },
  ] };
  const result = run(["-", "--format=json", "--category=FORM", "--limit=1"], JSON.stringify(dados));
  assert.equal(result.status, 0, result.stderr);
  const { paginacao, itens } = JSON.parse(result.stdout);
  assert.equal(paginacao.total, 2);
  assert.equal(itens.length, 1);
  assert.match(itens[0].id, /^(fórm:1|Form\/2)$/);

  const geral = run(["-", "--format=json", "--category=geral"], JSON.stringify(dados));
  assert.equal(geral.status, 0, geral.stderr);
  assert.deepEqual(JSON.parse(geral.stdout).itens.map(({ id }) => id), ["teclado"]);
});

test("cli rejeita filtro de categoria vazio", () => {
  const result = run(["-", "--category= "], JSON.stringify(sample));
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /categoria de filtro invalida/);
});

test("histórico conta mudanças de evidência sem confundir lacunas ou status", () => {
  const dir = mkdtempSync(join(tmpdir(), "historico-evidencia-"));
  const controle = {
    id: "controle", titulo: "Controle", status: "aprovado", evidencia: "Evidência constante",
  };
  const check = {
    id: "teclado", titulo: "Navegação", status: "pendente", evidencia: "SINTETICA_1",
  };
  const inputs = [
    [controle, check],
    [controle, { ...check, evidencia: "SINTETICA_2" }],
    [controle],
    [controle, { ...check, evidencia: "SINTETICA_3" }],
    [controle, { ...check, evidencia: "SINTETICA_4", status: "aprovado" }],
  ];
  try {
    const paths = inputs.map((itens, index) => {
      const file = join(dir, `dia-${index + 1}.json`);
      writeFileSync(file, JSON.stringify({
        pagina: "https://exemplo.local", data: `2026-11-0${index + 1}`, itens,
      }));
      return file;
    });
    const args = [paths.at(-1), "--history=" + paths.slice(0, -1).join(",")];
    const json = run([...args, "--format=json"]);
    assert.equal(json.status, 0, json.stderr);
    const report = JSON.parse(json.stdout);
    const criterion = report.criterios.find((item) => item.id === "teclado");
    assert.equal(criterion.mudancasDeEvidencia, 2);
    assert.equal(criterion.mudancasDeStatus, 1);
    assert.equal(report.criterios.find((item) => item.id === "controle").mudancasDeEvidencia, 0);
    assert.deepEqual(report.totais, { melhorias: 1, regressoes: 0, inclusoes: 1, remocoes: 1 });
    assert.doesNotMatch(json.stdout, /SINTETICA_/);

    const markdown = run(args);
    assert.equal(markdown.status, 0, markdown.stderr);
    assert.match(markdown.stdout, /teclado[^\n]*Mudancas de evidencia: 2/);
    assert.doesNotMatch(markdown.stdout, /controle[^\n]*Mudancas de evidencia:/);
    assert.doesNotMatch(markdown.stdout, /SINTETICA_/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("historico localiza a origem invalida e recupera apos corrigir a entrada", () => {
  const dir = mkdtempSync(join(tmpdir(), "historico-recuperacao-"));
  try {
    const paths = ["anterior-1", "anterior-2", "atual"].map(name => join(dir, name + ".json"));
    const fixtures = paths.map((path, i) => JSON.stringify({
      pagina: "Página inteiramente fictícia",
      data: "2026-12-0" + (i + 1),
      itens: [{ id: "visual:1", titulo: "Critério sintético", status: "pendente", evidencia: "" }],
    }));
    const args = [paths[2], "--history=" + paths.slice(0, 2).join(","), "--format=json"];
    for (const [index, content, label, reason] of [
      [1, "marcador-privado-ficticio = quebrado", /Historico, entrada 2:/, /JSON invalido/],
      [2, JSON.stringify({ ...JSON.parse(fixtures[2]), itens: [{
        id: "marcador-privado-ficticio", titulo: "Teste", status: "inválido", evidencia: "",
      }] }), /Avaliacao atual:/, /status invalido no item 1/],
    ]) {
      fixtures.forEach((fixture, i) => writeFileSync(paths[i], i === index ? content : fixture));
      const failed = spawnSync(process.execPath, ["dist/cli.js", ...args], { encoding: "utf8", timeout: 10000 });
      assert.equal(failed.status, 2, failed.stderr);
      assert.equal(failed.stdout, "");
      assert.match(failed.stderr, label);
      assert.match(failed.stderr, reason);
      assert.doesNotMatch(failed.stderr, /marcador|\bat\b/);
      assert.ok(!failed.stderr.includes(dir));
      assert.equal(readFileSync(paths[index], "utf8"), content);
      writeFileSync(paths[index], fixtures[index]);
      const restored = spawnSync(process.execPath, ["dist/cli.js", ...args], { encoding: "utf8", timeout: 10000 });
      assert.equal(restored.status, 0, restored.stderr);
      assert.deepEqual(JSON.parse(restored.stdout).snapshots.map(snapshot => snapshot.data),
        ["2026-12-01", "2026-12-02", "2026-12-03"]);
    }

    const missing = run([paths[2], "--history=" + paths[0] + "," + join(dir, "ausente.json")]);
    assert.equal(missing.status, 2, missing.stderr);
    assert.equal(missing.stdout, "");
    assert.match(missing.stderr, /Historico, entrada 2: falha de leitura \(ENOENT\)/);
    assert.ok(!missing.stderr.includes(dir));
    assert.doesNotMatch(missing.stderr, /ausente\.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("cli exporta comparacao estruturada sem o texto das evidencias", () => withFixtures((now, old) => {
  const previous = { ...sample, data: "2026-11-01", itens: sample.itens.map((item) => ({
    ...item, status: "pendente", evidencia: "Evidência anterior fictícia",
  })) };
  writeFileSync(old, JSON.stringify(previous));
  const before = [readFileSync(now, "utf8"), readFileSync(old, "utf8")];

  const result = run([now, "--compare=" + old, "--format=json"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.deepEqual(JSON.parse(result.stdout), {
    pagina: sample.pagina, dataAnterior: previous.data, dataAtual: sample.data,
    resumo: { novo: 0, removido: 0, melhorou: 1, regrediu: 0, aplicabilidade: 0, inalterado: 1 },
    alteracoes: [
      { id: "rotulos", titulo: "Rotulos", antes: "pendente", depois: "pendente",
        tipo: "inalterado", evidenciaAlterada: true, tituloAlterado: false },
      { id: "teclado", titulo: "Teclado", antes: "pendente", depois: "aprovado",
        tipo: "melhorou", evidenciaAlterada: true, tituloAlterado: false },
    ],
  });
  assert.deepEqual([readFileSync(now, "utf8"), readFileSync(old, "utf8")], before);

  const different = run(["-", "--compare=" + old, "--format=json"],
    JSON.stringify({ ...sample, pagina: "https://exemplo.local/diferente" }));
  assert.equal(different.status, 2);
  assert.equal(different.stdout, "");
  assert.match(different.stderr, /mesma pagina/);
}));

test("cli seleciona pendências sem evidência antes de paginar", () => {
  const input = JSON.stringify({ ...sample, itens: [
    ...sample.itens,
    { id: "zoom", titulo: "Zoom", status: "pendente", evidencia: "   " },
    { id: "fonte", titulo: "Fonte", status: "aprovado", evidencia: "" },
  ] });
  const output = run(["-", "--format=json", "--status=pendente", "--evidence=missing", "--limit=1"], input);
  assert.equal(output.status, 0, output.stderr);
  assert.deepEqual(JSON.parse(output.stdout).itens.map((item) => item.id), ["zoom"]);
  const present = run(["-", "--format=json", "--status=pendente", "--evidence=present"], input);
  assert.equal(present.status, 0, present.stderr);
  assert.deepEqual(JSON.parse(present.stdout).itens.map((item) => item.id), ["rotulos"]);
  const invalid = run(["-", "--evidence=unknown"], input);
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, "");
});

test("totals compartilha so a contagem filtrada antes da paginacao", () => withFixtures((now) => {
  const original = readFileSync(now);
  const result = run([now, "--format=totals", "--status=pendente", "--query=Rotulos", "--offset=50", "--limit=1"]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { total: 1 });
  const empty = run([now, "--format=totals", "--query=nao-existe"]);
  assert.equal(empty.status, 0, empty.stderr);
  assert.deepEqual(JSON.parse(empty.stdout), { total: 0 });
  assert.deepEqual(readFileSync(now), original);
}));

test("totals nao aceita mistura com relatorios de comparacao ou historico", () => withFixtures((now, old) => {
  for (const mode of ["compare", "history"]) {
    const result = run([now, "--format=totals", `--${mode}=${old}`]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /comparacao|historico/);
  }
}));

test("cli rejeita Unicode incompleto sem corromper texto válido na exportação", () => {
  for (const field of ["pagina", "id", "titulo", "evidencia"]) {
    for (const invalid of ["\uD800", "\uDC00"]) {
      const input = structuredClone(sample);
      (field === "pagina" ? input : input.itens[0])[field] = "Teste " + invalid;
      for (const format of ["csv", "totals"]) {
        const result = run(["-", "--format=" + format], JSON.stringify(input));
        assert.equal(result.status, 2, field + " " + format);
        assert.equal(result.stdout, "");
        assert.match(result.stderr, /Unicode incompleto/);
      }
    }
  }

  const text = "Foco visível 🧭";
  const input = structuredClone(sample);
  input.itens[0].evidencia = text;
  const valid = run(["-", "--format=csv"], JSON.stringify(input));
  assert.equal(valid.status, 0, valid.stderr);
  assert.ok(valid.stdout.includes(text));
});

test("comparação rejeita opções incompatíveis antes de ler a avaliação", () => withFixtures((_now, old) => {
  for (const flag of ["--format=csv", "--status=pendente"]) {
    const result = run(["-", "--compare=" + old, flag], "não é JSON");
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /comparacao nao aceita filtros e requer markdown ou json/);
  }
}));

test("cli verifica pendências sem imprimir avaliação e distingue erro de entrada", () => withFixtures((now) => {
  const before = readFileSync(now);
  const pending = run([now, "--fail-on-pending"]);
  assert.deepEqual([pending.status, pending.stdout, pending.stderr], [1, "", ""]);
  const complete = { ...sample, itens: sample.itens.map((item) =>
    ({ ...item, status: item.id === "rotulos" ? "nao_aplicavel" : "aprovado" })) };
  const ok = run(["-", "--fail-on-pending"], JSON.stringify(complete));
  assert.deepEqual([ok.status, ok.stdout, ok.stderr], [0, "", ""]);
  const invalid = run(["-", "--fail-on-pending"], "{");
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, "");
  assert.match(invalid.stderr, /Erro:/);
  const filtered = run(["-", "--fail-on-pending", "--status=aprovado"], "{");
  assert.equal(filtered.status, 2);
  assert.match(filtered.stderr, /nao aceita filtros/);
  assert.deepEqual(readFileSync(now), before);
}));

test("diagnosticos da CLI nao revelam trechos JSON em nenhum modo", () => withFixtures((now, old) => {
  const malformed = 'SEGREDO_FICTICIO: nao e JSON';
  const modes = [[], ["--format=csv"], ["--format=json"], ["--format=plan"],
    ["--format=totals"], ["--fail-on-pending"], ["--compare=" + old], ["--history=" + old]];
  for (const mode of modes) {
    writeFileSync(now, malformed);
    for (const result of [run([now, ...mode]), run(["-", ...mode], malformed)]) {
      assert.equal(result.status, 2, mode.join(" "));
      assert.equal(result.stdout, "");
      assert.doesNotMatch(result.stderr, /SEGREDO|FICTICIO/);
      assert.match(result.stderr, /JSON invalido/);
    }
    assert.equal(readFileSync(now, "utf8"), malformed);
  }
}));

test("diagnosticos de entrada nao revelam identificadores privados", () => {
  const invalid = { ...sample, itens: [{ ...sample.itens[0], id: "ID_PRIVADO_FICTICIO", status: "invalido" }] };
  for (const mode of [[], ["--format=totals"], ["--fail-on-pending"]]) {
    const result = run(["-", ...mode], JSON.stringify(invalid));
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /ID_PRIVADO_FICTICIO/);
    assert.match(result.stderr, /status invalido no item 1/);
  }
});

test("diagnosticos de comparacao identificam a origem sem divulgar caminho nem identificador", () => withFixtures((now, old) => {
  const invalid = { ...sample, itens: [{ ...sample.itens[0], id: "ID_PRIVADO_FICTICIO", status: "invalido" }] };
  writeFileSync(old, JSON.stringify(invalid));
  const result = run([now, "--compare=" + old]);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.doesNotMatch(result.stderr, /ID_PRIVADO_FICTICIO/);
  assert.match(result.stderr, /Avaliacao anterior: status invalido no item 1/);
  assert.equal(readFileSync(old, "utf8"), JSON.stringify(invalid));

  const missing = old + ".CAMINHO_PRIVADO";
  for (const args of [[missing], [missing, "--format=totals"], [missing, "--fail-on-pending"], [now, "--compare=" + missing]]) {
    const failure = run(args);
    assert.equal(failure.status, 2);
    assert.equal(failure.stdout, "");
    assert.ok(!failure.stderr.includes(missing));
    assert.match(failure.stderr, /falha de leitura \(ENOENT\)/);
  }
}));

test("exemplo manual cobre teclado, rotulos e contraste sem modificar a avaliacao", () => {
  const path = "examples/avaliacao-manual.json";
  const before = readFileSync(path);
  const items = JSON.parse(before).itens;
  const report = run([path]);
  assert.equal(report.status, 0, report.stderr);
  for (const item of items) {
    assert.ok(report.stdout.includes(item.titulo));
    assert.ok(report.stdout.includes(item.evidencia.replace(/([*_{}\[\]()#+.!|<>~-])/g, "\\$1")));
  }
  assert.match(report.stdout, /1 aprovados, 2 pendentes, 0 nao aplicaveis/);
  const count = run([path, "--format=totals", "--status=pendente"]);
  assert.equal(count.status, 0, count.stderr);
  assert.deepEqual(JSON.parse(count.stdout), { total: 2 });
  assert.deepEqual(readFileSync(path), before);
});

test("diagnosticos de opcoes invalidas nao repetem dados do chamador", () => withFixtures((now) => {
  for (const arg of ["SEGREDO_FICTICIO", "--unknown=SEGREDO_FICTICIO", "--SEGREDO_FICTICIO", "--privatepath=SEGREDO_FICTICIO"]) {
    const result = run([now, arg]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /SEGREDO_FICTICIO|unknown|privatepath/);
  }
}));
test("CLI recusa links simbolicos finais para arquivos de avaliacao", {skip: process.platform === "win32"}, () => withFixtures((now, old) => {
  const alias = old + ".link";
  require("node:fs").symlinkSync(now, alias);
  const before = readFileSync(now);
  for (const args of [[alias], [now, "--compare=" + alias], [now, "--history=" + alias]]) {
    const result = run(args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /regular/);
    assert.ok(!result.stderr.includes(alias));
  }
  assert.deepEqual(readFileSync(now), before);
}));

test("CLI aceita limite exato e recusa um byte a mais sem alterar entrada", () => withFixtures((now) => {
  const json = JSON.stringify(sample);
  const exact = json + " ".repeat(1_000_000 - Buffer.byteLength(json));
  for (const content of [exact, exact + " "]) {
    writeFileSync(now, content);
    const result = run([now, "--format=totals"]);
    if (content === exact) {
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), { total: 2 });
    } else {
      assert.equal(result.status, 2);
      assert.match(result.stderr, /1 MB/);
      assert.equal(result.stdout, "");
    }
    assert.equal(readFileSync(now, "utf8"), content);
  }
}));

test("CLI recusa FIFO sem bloquear a leitura", {skip: process.platform === "win32"}, () => withFixtures((now) => {
  const fifo = now + ".fifo";
  const created = spawnSync("mkfifo", [fifo]);
  assert.equal(created.status, 0, String(created.stderr));
  const result = spawnSync(process.execPath, ["dist/cli.js", fifo, "--format=totals"],
    { encoding: "utf8", timeout: 3000 });
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /regular/);
}));
