#!/usr/bin/env python3
"""Archive an already verified operational directory; verify every extracted byte."""
import hashlib
from pathlib import Path
import sys
import tempfile
import zipfile


def build(root, archive):
    root = root.resolve(strict=True)
    archive = archive.absolute()
    checksum = archive.with_suffix(archive.suffix + ".sha256")
    if not root.is_dir() or root in archive.resolve().parents or archive.exists() or checksum.exists():
        raise ValueError("Use a new archive outside the verified package")
    if archive.suffix != ".zip" or not archive.parent.is_dir():
        raise ValueError("Expected a new ZIP in an existing output directory")
    files = sorted(p for p in root.rglob("*") if p.is_file())
    names = [p.relative_to(root).as_posix() for p in files]
    if "package-manifest.json" not in names or any(p.is_symlink() for p in root.rglob("*")):
        raise ValueError("Expected a verified operational inventory without aliases")
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p, name in zip(files, names):
            z.write(p, name)
    with tempfile.TemporaryDirectory() as d, zipfile.ZipFile(archive) as z:
        if z.testzip() is not None or z.namelist() != names:
            raise ValueError("Operational ZIP inventory or CRC mismatch")
        z.extractall(d)
        if any((Path(d) / name).read_bytes() != p.read_bytes() for p, name in zip(files, names)):
            raise ValueError("Operational ZIP extraction differs")
    with archive.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    with checksum.open("x", encoding="utf-8") as f:
        f.write(digest + "  " + archive.name + "\n")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: package-operational-zip.py VERIFIED_DIRECTORY NEW_ZIP")
    build(Path(sys.argv[1]), Path(sys.argv[2]))
