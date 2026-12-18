#!/usr/bin/env python3
"""Check the Git index before publication, and repeat in CI after publication.

Output only counts/categories. Never log names, matched terms or file contents.
Not a substitute for an authorized confidentiality review.
"""
import argparse
import collections
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

MAX_BYTES = 64 * 1024 * 1024
PRIVATE_SEGMENTS = {".git", ".obsidian", ".mdse", "private", "evidence", "node_modules", "_ops"}
PRIVATE_SUFFIXES = {".qea", ".qeax", ".eap", ".eapx", ".xlsx", ".xlsm", ".pem", ".key", ".pfx", ".p12"}
REVIEWED_BINARY = {
    "tools/core/vendor/sqljs/sql-wasm.wasm": "6918fd54c1192011b85af0365a819411285bb5579b9ae6a7308778a1750a2765",
}
CREDENTIALS = (
    rb"-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/]{40,}",
    rb"(?<![A-Za-z0-9_])gh[pousr]_[A-Za-z0-9]{36,}",
    rb"(?<![A-Za-z0-9_])github_pat_[A-Za-z0-9_]{65,}",
    rb"(?<![A-Za-z0-9_])glpat-[A-Za-z0-9_-]{20,}",
    rb"(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])",
)

def path_hold(name):
    parts = name.lower().split("/")
    return (any(p in PRIVATE_SEGMENTS or p.startswith(".env") and p != ".env.example" for p in parts)
            or Path(name).suffix.lower() in PRIVATE_SUFFIXES)

def inspect(name, data, terms=()):
    if path_hold(name):
        return "prohibited_path"
    if any(t in name.casefold() for t in terms):
        return "private_identifier"
    if name in REVIEWED_BINARY:
        return None if hashlib.sha256(data).hexdigest() == REVIEWED_BINARY[name] else "unreviewed_binary"
    if b"\0" in data:
        return "unreviewed_binary"
    try:
        decoded = data.decode("utf-8")
    except UnicodeDecodeError:
        return "unreviewed_encoding"
    if any(re.search(p, data) for p in CREDENTIALS):
        return "credential_pattern"
    if terms and any(t in decoded.casefold() for t in terms):
        return "private_identifier"
    return None

def load_terms(root, filename):
    if filename is None:
        return ()
    p = Path(filename).resolve(strict=True)
    if p == root or root in p.parents or not p.is_file():
        raise ValueError("private denylist must be a file outside this repository")
    values = tuple(t.strip().casefold() for t in p.read_text(encoding="utf-8").splitlines()
                   if t.strip() and not t.lstrip().startswith("#"))
    if not values or any(len(t) < 4 for t in values):
        raise ValueError("private denylist must contain identifiers of at least four characters")
    return values

def scan_index(root, terms):
    entries = subprocess.check_output(["git", "ls-files", "--stage", "-z"], cwd=root).split(b"\0")
    counts = collections.Counter()
    with subprocess.Popen(["git", "cat-file", "--batch"], cwd=root,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
        for raw in entries:
            if not raw:
                continue
            counts["tracked_entries"] += 1
            try:
                metadata, name = raw.split(b"\t", 1)
                mode, oid, stage = metadata.split()
                name = name.decode("utf-8")
                if stage != b"0" or mode not in (b"100644", b"100755"):
                    counts["hold_unsupported_index_entry"] += 1
                    continue
                if path_hold(name):
                    counts["hold_prohibited_path"] += 1
                    continue
                proc.stdin.write(oid + b"\n")
                proc.stdin.flush()
                header = proc.stdout.readline().split()
                if len(header) != 3 or header[0] != oid or header[1] != b"blob":
                    raise RuntimeError("unexpected object response")
                size = int(header[2])
                if size < 0 or size > MAX_BYTES:
                    raise RuntimeError("object exceeds review size")
                data = proc.stdout.read(size)
                if len(data) != size or proc.stdout.read(1) != b"\n":
                    raise RuntimeError("short object response")
                reason = inspect(name, data, terms)
                counts["hold_" + reason if reason else "scanned_ok"] += 1
            except Exception:
                counts["hold_index_scan_error"] += 1
                # Protocol may now be out of sync; stop without printing exception or data.
                proc.kill()
                break
        if proc.poll() is None:
            proc.stdin.close()
        if proc.wait() != 0:
            counts["hold_git_object_reader"] += 1
    return counts

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--private-denylist", help="local-only newline-separated terms outside the checkout")
    args = p.parse_args()
    try:
        root = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip()).resolve()
        terms = load_terms(root, args.private_denylist)
        counts = scan_index(root, terms)
        if not counts["tracked_entries"]:
            counts["hold_empty_index"] += 1
        holds = sum(v for k, v in counts.items() if k.startswith("hold_"))
        print(json.dumps({"scope": "Git index only", "privateDenylistUsed": bool(terms),
                          "counts": dict(counts), "holdCount": holds,
                          "qualification": "limited screening; human confidentiality review required"}, sort_keys=True))
        return 1 if holds else 0
    except Exception:
        print("Public-data scan held: configuration or Git index could not be verified. No details logged.", file=sys.stderr)
        return 1

if __name__ == "__main__":
    sys.exit(main())
