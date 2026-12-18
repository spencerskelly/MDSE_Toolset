#!/usr/bin/env python3
"""Stage only the transfer inventory, then verify the actual Git index bytes."""
import hashlib
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
INVENTORY = "migration/source-inventory.json"

def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)

def main():
    m = json.loads((ROOT / INVENTORY).read_text(encoding="utf-8"))
    expected = {}
    for record in m["files"] + m["derived"]:
        name = record["path"]
        p = ROOT / name
        b = p.read_bytes()
        if hashlib.sha256(b).hexdigest() != record["sha256"]:
            raise RuntimeError(f"Working bytes changed: {name}")
        digest = hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest()
        if record.get("gitBlob", digest) != digest:
            raise RuntimeError(f"Source identity mismatch: {name}")
        expected[name] = (record.get("mode", "100644"), digest)
    b = (ROOT / INVENTORY).read_bytes()
    expected[INVENTORY] = ("100644", hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest())
    # Explicitly stage every previously tracked selected file even if a new ignore pattern matches it.
    for name in expected:
        git("add", "-f", "--", name)
    changed = set(git("diff", "--cached", "--name-only", "-z").decode().rstrip("\0").split("\0"))
    if changed != expected.keys():
        raise RuntimeError(f"Unexpected staged path set: {sorted(changed ^ expected.keys())}")
    staged = {}
    for line in git("ls-files", "--stage", "-z").split(b"\0"):
        if not line:
            continue
        meta, path = line.split(b"\t", 1)
        name = path.decode()
        if name not in expected:
            continue
        mode, digest, stage = meta.decode().split()
        if stage != "0":
            raise RuntimeError(f"Unmerged path: {name}")
        staged[name] = (mode, digest)
    if staged != expected:
        raise RuntimeError("Git index bytes or file mode differ from verified inventory")
    print(f"Verified {len(staged)} staged paths against the source and derived inventory.")

if __name__ == "__main__":
    main()
