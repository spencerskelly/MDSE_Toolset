#!/usr/bin/env python3
"""Copy an explicitly pinned, allowlisted tracked snapshot, never Git ancestry.
Run only from a clean new-repository checkout on an authorized destination project.
No source code execution, publishing, dependency installation or remote writes.
"""
import csv
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SPEC = json.loads((ROOT / "migration/source-selection.json").read_text(encoding="utf-8"))

def git(*args, cwd=ROOT):
    return subprocess.check_output(["git", *args], cwd=cwd)

def blob_hash(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def sha256(data):
    return hashlib.sha256(data).hexdigest()

def safe_path(name):
    p = PurePosixPath(name)
    if not name or p.is_absolute() or name != p.as_posix() or "\\" in name or any(
        x in (".", "..", ".git") or ":" in x or x.endswith((".", " ")) for x in p.parts
    ):
        raise ValueError(f"Unsafe source path: {name}")
    if re.search(r"\.(qea|qeax|eap|eapx|xlsx|xlsm|pem|key|pfx|p12)$", name, re.I):
        raise ValueError(f"Prohibited source type: {name}")
    return p

def run():
    if git("status", "--porcelain", "--untracked-files=all").strip():
        raise RuntimeError("Use a clean checkout")
    if any((ROOT / p).exists() for p in ["tools", "testing", "governance", "package.json"]):
        raise RuntimeError("Source appears already imported; never overwrite")
    pin = SPEC["commit"]
    if not re.fullmatch(r"[a-f0-9]{40}", pin):
        raise ValueError("Invalid source pin")
    with tempfile.TemporaryDirectory(prefix="mdse-baseline-") as d:
        src = Path(d) / "source"
        src.mkdir()
        git("init", "-q", cwd=src)
        git("fetch", "--depth=1", "--no-tags", SPEC["source"], pin, cwd=src)
        if git("rev-parse", "FETCH_HEAD", cwd=src).decode().strip() != pin:
            raise RuntimeError("Source pin mismatch")
        records = {}
        for entry in git("ls-tree", "-r", "-z", pin, cwd=src).split(b"\0"):
            if not entry:
                continue
            metadata, raw = entry.split(b"\t", 1)
            mode, typ, sha = metadata.decode().split()
            name = raw.decode("utf-8")
            if name not in SPEC["files"] and not any(name.startswith(p) for p in SPEC["directories"]):
                continue
            safe_path(name)
            if typ != "blob" or mode not in ("100644", "100755"):
                raise RuntimeError(f"Unsupported Git entry: {name} ({mode}, {typ})")
            if name.casefold() in {n.casefold() for n in records}:
                raise RuntimeError(f"Path case collision: {name}")
            records[name] = (mode, sha)
        missing = set(SPEC["files"]) - records.keys()
        if missing:
            raise RuntimeError(f"Missing required source files: {sorted(missing)}")
        # Use a single archive of the selected source paths; verify every byte against the Git tree.
        paths = SPEC["files"] + [p.rstrip("/") for p in SPEC["directories"]]
        archive = git("archive", "--format=tar", pin, "--", *paths, cwd=src)
        payload = {}
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:") as tar:
            for item in tar:
                if item.isdir():
                    continue
                name = item.name
                safe_path(name)
                if name not in records or not item.isfile() or name in payload:
                    raise RuntimeError(f"Unexpected archive entry: {name}")
                f = tar.extractfile(item)
                data = f.read()
                if blob_hash(data) != records[name][1]:
                    raise RuntimeError(f"Blob mismatch: {name}")
                if data.startswith(b"version https://git-lfs.github.com/spec/v1\n"):
                    raise RuntimeError(f"Unresolved Git LFS pointer: {name}")
                payload[name] = data
        if payload.keys() != records.keys():
            raise RuntimeError("Archive inventory does not match selected tree")

        # A temporary compatibility inventory, not historical governance.
        old_rules = git("show", pin + ":governance/RULESET.md", cwd=src).decode("utf-8")
        old_csv = git("show", pin + ":governance/register/rules-register.csv", cwd=src).decode("utf-8")
        rows = list(csv.DictReader(io.StringIO(old_csv)))
        retired = set(SPEC["retiredDevelopmentRules"])
        active = {r["ID"] for r in rows if r["Status"] in ("Active", "Check") and r["ID"] not in retired}
        extracted = set()
        rules = [
            "# Transitional compatibility inventory",
            "",
            "Non-normative evidence extracted from the pinned legacy source. Active/Check labels describe",
            "legacy status, not new approval. Review every retained constraint against Product Definition",
            "and machine-readable contracts. Old development process and historical references do not govern.",
            "Do not delete a valid requirement or weaken a test during reconciliation.",
            "",
        ]
        section = subsection = None
        wrote_section = wrote_sub = None
        for line in old_rules.splitlines():
            if line.startswith("## "):
                if line == "## Retired rules":
                    break
                section, subsection = line, None
            elif line.startswith("### "):
                subsection = line
            match = re.match(r"^- \*\*([A-Z]{3}-\d{3})\*\* · ", line)
            if not match or match.group(1) not in active:
                continue
            if section != wrote_section:
                rules += ["", section]
                wrote_section, wrote_sub = section, None
            if subsection and subsection != wrote_sub:
                rules += ["", subsection]
                wrote_sub = subsection
            rules.append(line)
            extracted.add(match.group(1))
        if extracted != active:
            raise RuntimeError(f"Compatibility inventory mismatch: {sorted(active ^ extracted)}")
        # Preserve legacy row order and CSV quoting used by the current validator.
        buf = io.StringIO(newline="")
        writer = csv.DictWriter(buf, fieldnames=list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(r for r in rows if r["ID"] in active)
        generated = {
            "governance/RULESET.md": ("\n".join(rules) + "\n").encode(),
            "governance/register/rules-register.csv": buf.getvalue().encode(),
            "governance/README.md": (
                "# Operational contracts and compatibility inventory\n\n"
                "See [Product Definition](../docs/product-definition/README.md) for current intended behavior. "
                "Machine-readable schemas and language contracts define precise data semantics. "
                "RULESET.md and its CSV are temporary reconciliation evidence, not a decision log or "
                "authority over the new repository. Preserve valid requirements until explicitly reconciled.\n"
            ).encode(),
        }
        inventory = {
            "schema": 1, "source": SPEC["source"], "sourceCommit": pin,
            "release": SPEC["release"], "qualification": "candidate-unqualified",
            "files": [{"path": n, "gitBlob": records[n][1], "sha256": sha256(payload[n]),
                       "bytes": len(payload[n]), "mode": records[n][0]} for n in sorted(payload)],
            "derived": [{"path": n, "sha256": sha256(b)} for n, b in sorted(generated.items())],
            "legacyActiveCheckCount": len(active), "retiredDevelopmentRules": sorted(retired),
            "redlineCandidateNotIntegrated": SPEC["redlineCandidate"],
        }
        generated["migration/source-inventory.json"] = (json.dumps(inventory, indent=2) + "\n").encode()

        # Refuse all overwrites, symlinked destination ancestors and aliases before creating files.
        for name in [*payload, *generated]:
            p = ROOT / safe_path(name)
            if p.exists() or p.is_symlink():
                raise RuntimeError(f"Destination already exists: {name}")
            for ancestor in p.parents:
                if ancestor == ROOT:
                    break
                if ancestor.is_symlink() or (ancestor.exists() and not ancestor.is_dir()):
                    raise RuntimeError(f"Unsafe destination ancestor: {ancestor}")
        created = []
        try:
            for name, data in [*payload.items(), *generated.items()]:
                p = ROOT / name
                p.parent.mkdir(parents=True, exist_ok=True)
                with p.open("xb") as f:
                    f.write(data)
                created.append(p)
                if name in records and records[name][0] == "100755":
                    p.chmod(0o755)
        except Exception:
            for p in reversed(created):
                p.unlink()
            raise
        print(f"Copied {len(payload)} byte-verified source files; {len(active)} legacy constraints to reconcile.")
        print("No Git ancestry copied. No source executed. No production authorization.")

if __name__ == "__main__":
    run()
