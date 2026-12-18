#!/usr/bin/env python3
"""Limited public-snapshot gate. Never print matching values or file contents.
Not a substitute for human confidentiality review or a private company denylist.
"""
import json
import re
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
INVENTORY = ROOT / "migration/source-inventory.json"
PATTERNS = (
    rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/]{40,}",
    rb"(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{36,}",
    rb"(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{65,}",
    rb"(?<![A-Za-z0-9_])glpat-[A-Za-z0-9_-]{20,}",
    rb"(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])",
)
ALLOWED_BINARY = {"tools/core/vendor/sqljs/sql-wasm.wasm"}
PROHIBITED_SEGMENTS = {".git", ".obsidian", ".mdse", "private", "evidence", "node_modules", "_ops"}

def main():
    inventory = json.loads(INVENTORY.read_text(encoding="utf-8"))
    failures = []
    scanned = 0
    for record in inventory["files"] + inventory["derived"]:
        name = record["path"]
        path = ROOT / name
        if any(part.lower() in PROHIBITED_SEGMENTS for part in Path(name).parts):
            failures.append("prohibited path segment")
            continue
        data = path.read_bytes()
        if b"\0" in data:
            if name not in ALLOWED_BINARY or not data.startswith(b"\0asm"):
                failures.append("unreviewed binary")
            continue
        try:
            data.decode("utf-8")
        except UnicodeDecodeError:
            failures.append("unreviewed encoding")
            continue
        scanned += 1
        if any(re.search(pattern, data) for pattern in PATTERNS):
            failures.append("credential-like content")
    print(json.dumps({"textFilesScanned": scanned, "allowedBinary": len(ALLOWED_BINARY),
                      "holdCount": len(failures), "holdCategories": sorted(set(failures)),
                      "scope": "limited path, encoding and high-confidence credential patterns; not a confidentiality certification"}))
    if failures:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
