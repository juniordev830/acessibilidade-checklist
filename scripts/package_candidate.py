"""Build a deterministic internal validation ZIP from the locally built CLI."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
MODULES = ("analytics", "cli", "compare", "history", "remediation", "report")
FILES = (
    "README.md", "package.json", "tsconfig.json", "docs/CANDIDATO.md",
    "docs/ENGENHARIA_REVERSA.md", "docs/GUIA_DE_VALIDACAO.md",
    "docs/specs/mudancas-de-evidencia.md", "docs/specs/origem-invalida-no-historico.md",
    "examples/avaliacao.json", "examples/avaliacao-manual.json",
    "tests/workflow.test.cjs", "scripts/package_candidate.py",
    "scripts/test_candidate.py", "scripts/benchmark.py",
    *(f"src/{name}.ts" for name in MODULES),
    *(f"dist/{name}.js" for name in MODULES),
    *(f"tests/{name}.test.cjs" for name in MODULES),
)

def build(output):
    entries = {}
    for name in FILES:
        path = ROOT / name
        if not path.is_file() or path.resolve() != path:
            raise ValueError("candidato requer arquivos regulares e compilacao concluida")
        entries[name] = path.read_bytes()
    version = json.loads(entries["package.json"])["version"]
    entries["MANIFEST.json"] = (json.dumps({
        "version": version, "status": "internal-validation-candidate",
        "sha256": {name: hashlib.sha256(data).hexdigest() for name, data in entries.items()},
    }, sort_keys=True, indent=2) + "\n").encode("utf-8")
    with ZipFile(output, "x") as archive:
        for name, data in sorted(entries.items()):
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)
    return hashlib.sha256(output.read_bytes()).hexdigest()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    print(build(parser.parse_args().output))
