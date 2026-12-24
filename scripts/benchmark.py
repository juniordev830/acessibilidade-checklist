"""Measure CLI startup, validation and totals on synthetic assessments."""
import json
from pathlib import Path
from statistics import median
import subprocess
import tempfile
from time import perf_counter

ROOT = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as directory:
    path = Path(directory) / "assessment.json"
    for count in (10, 50, 100):
        fixture = {"pagina": "exemplo ficticio", "data": "2026-01-01",
                   "itens": [{"id": f"fixture:{i}", "titulo": "Navegacao",
                              "evidencia": "Evidencia sintetica", "status": "pendente"}
                             for i in range(count)]}
        payload = json.dumps(fixture).encode()
        path.write_bytes(payload)
        samples = []
        for run in range(6):
            start = perf_counter()
            output = subprocess.check_output(["node", "dist/cli.js", str(path), "--format=totals"], cwd=ROOT)
            elapsed = (perf_counter() - start) * 1000
            assert json.loads(output) == {"total": count}
            assert path.read_bytes() == payload
            if run:
                samples.append(elapsed)
        print(f"{count} itens, {len(payload)} bytes: mediana {median(samples):.2f} ms (5 execucoes CLI)")
