"""Verify reproducibility, manifest and independent use without npm install."""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from zipfile import ZipFile
from package_candidate import FILES, build

class CandidateTest(unittest.TestCase):
    def test_candidate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            a, b = root / "a.zip", root / "b.zip"
            digest = build(a)
            self.assertEqual(digest, build(b))
            self.assertEqual(a.read_bytes(), b.read_bytes())
            with self.assertRaises(FileExistsError):
                build(a)
            clean = root / "clean"
            with ZipFile(a) as archive:
                self.assertIsNone(archive.testzip())
                manifest = json.loads(archive.read("MANIFEST.json"))
                self.assertEqual(set(archive.namelist()), set(FILES) | {"MANIFEST.json"})
                self.assertEqual(set(manifest["sha256"]), set(FILES))
                for name, checksum in manifest["sha256"].items():
                    self.assertEqual(hashlib.sha256(archive.read(name)).hexdigest(), checksum)
                archive.extractall(clean)
            fixture = clean / "examples/avaliacao-manual.json"
            before = fixture.read_bytes()
            def cli(*args):
                return subprocess.run(["node", "dist/cli.js", str(fixture), *args],
                                      cwd=clean, capture_output=True, text=True, timeout=10)
            report = cli("--format=totals", "--status=pendente")
            self.assertEqual(report.returncode, 0, report.stderr)
            self.assertEqual(json.loads(report.stdout), {"total": 2})
            pending = cli("--fail-on-pending")
            self.assertEqual((pending.returncode, pending.stdout, pending.stderr), (1, "", ""))
            detailed = cli("--format=json")
            self.assertEqual(detailed.returncode, 0, detailed.stderr)
            self.assertEqual(json.loads(detailed.stdout)["resumo"]["total"], 3)
            self.assertEqual(fixture.read_bytes(), before)
            self.assertFalse((clean / "node_modules").exists())
            print(f"Candidato 2x: {a.stat().st_size} bytes SHA256 {digest}")

if __name__ == "__main__":
    unittest.main()
