"""Regression tests for the standalone CLI candidate export (no model dependencies)."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class CandidateSidecar(unittest.TestCase):
    def test_pending_only_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as work:
            location = Path(work)
            source = location / "transcript.txt"
            source.write_text("[2.000 -> 4.000] Use cloud code today.\n", encoding="utf-8")
            segments = location / "segments.json"
            segments.write_text(json.dumps({"segments": [
                {"start": 2.0, "end": 4.0, "text": "Use cloud code today."}
            ]}), encoding="utf-8")
            fixed = [location / "transcript.fixed.txt", location / "segments.fixed.json"]
            for f in fixed:
                f.write_bytes(b"previous output stays")
            protected = {p: p.read_bytes() for p in [source, segments, *fixed]}
            output = location / "corrections.json"

            def invoke(*args, code=0):
                p = subprocess.run([sys.executable, "-m", "vsum", *map(str, args)],
                                   cwd=location, capture_output=True,
                                   env=dict(os.environ, PYTHONPATH=str(ROOT)))
                self.assertEqual(p.returncode, code, p.stderr)
                return p

            def run(*args, code=0):
                return invoke("fix", *args, code=code)

            run(source, "--json", output)  # Old dry run remains side-effect free.
            self.assertFalse(output.exists())
            run(source, "--candidates-json", output)
            [candidate] = json.loads(output.read_text(encoding="utf-8"))["corrections"]
            self.assertEqual((candidate["sec"], candidate["surface"], candidate["replacement"]),
                             (2.0, "cloud code", "Claude Code"))
            self.assertIs(candidate["applied"], False)
            prior = output.read_bytes()
            collision = location / "fix"
            collision.mkdir()
            untouched = collision / "keep"
            untouched.write_bytes(b"not a transcript or output")
            alternate = location / "collision.json"
            run(source.name, "--candidates-json", alternate.name)
            self.assertEqual(alternate.read_bytes(), prior)
            self.assertEqual(untouched.read_bytes(), b"not a transcript or output")
            run(source, "--candidates-json", output, code=2)
            self.assertEqual(output.read_bytes(), prior)
            for flag in [("--apply",), ("--apply-medium",), ("--json", str(output))]:
                new = location / "conflict.json"
                run(source, "--candidates-json", new, *flag, code=2)
                self.assertFalse(new.exists())
            run(location, "--candidates-json", location / "batch.json", code=2)
            self.assertFalse((location / "batch.json").exists())
            empty_source = location / "empty.txt"
            empty_source.write_text("[2.000 -> 4.000] Hello world.\n", encoding="utf-8")
            zero = location / "zero.json"
            run(empty_source, "--candidates-json", zero)
            self.assertEqual(json.loads(zero.read_text(encoding="utf-8")), {"corrections": []})
            self.assertEqual({p: p.read_bytes() for p in protected}, protected)
            untouched.unlink()
            collision.rmdir()
            collision.write_bytes(b"literal file named fix")
            for token in ("fix", "./fix"):
                self.assertTrue(invoke(token, "--version").stdout.startswith(b"vsum "))
            self.assertEqual(collision.read_bytes(), b"literal file named fix")


if __name__ == "__main__":
    unittest.main()
