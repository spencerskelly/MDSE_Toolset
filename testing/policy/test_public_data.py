import importlib.util
import subprocess
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("public_data", Path(__file__).resolve().parents[2] / "scripts" / "check-public-data.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class PublicDataTests(unittest.TestCase):
    def test_safe_and_prohibited_paths(self):
        self.assertIsNone(mod.inspect("testing/fixtures/synthetic.md", b"# Synthetic model"))
        self.assertEqual(mod.inspect("test.xlsx", b""), "prohibited_path")
        self.assertEqual(mod.inspect("private/input.txt", b""), "prohibited_path")
        self.assertEqual(mod.inspect(".env.production", b""), "prohibited_path")
        self.assertEqual(mod.inspect("artifact.bin", b"\0data"), "unreviewed_binary")
        self.assertEqual(mod.inspect(next(iter(mod.REVIEWED_BINARY)), b"changed"), "unreviewed_binary")

    def test_credential_and_private_terms(self):
        self.assertEqual(mod.inspect("test.txt", b"gh" + b"p_" + b"x" * 36), "credential_pattern")
        self.assertEqual(mod.inspect("test.txt", b"example identifier", ("identifier",)), "private_identifier")
        self.assertEqual(mod.inspect("example-identifier.md", b"safe", ("identifier",)), "private_identifier")

    def test_index_not_unstaged_worktree(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            p = root / "synthetic.txt"
            p.write_bytes(b"safe")
            subprocess.run(["git", "add", "synthetic.txt"], cwd=root, check=True)
            p.write_bytes(b"gh" + b"p_" + b"x" * 36)
            self.assertEqual(mod.scan_index(root, ())["scanned_ok"], 1)
            subprocess.run(["git", "add", "synthetic.txt"], cwd=root, check=True)
            self.assertEqual(mod.scan_index(root, ())["hold_credential_pattern"], 1)

    def test_denylist_must_be_outside(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "terms.txt"
            p.write_text("example", encoding="utf-8")
            with self.assertRaises(ValueError):
                mod.load_terms(Path(d).resolve(), str(p))

if __name__ == "__main__":
    unittest.main()
