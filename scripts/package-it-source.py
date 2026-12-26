#!/usr/bin/env python3
"""Export/verify an evaluation-only, commit-pinned IT source ZIP. No Git history."""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import unicodedata
import zipfile

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
MANIFEST = "package-manifest.json"
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 512 * 1024 * 1024
TOP = {
    ".editorconfig", ".gitattributes", ".gitignore", ".nvmrc",
    "AGENTS.md", "CONTRIBUTING.md", "README.md", "SECURITY.md", "CHANGELOG.md",
    "package.json", "package-lock.json", "tsconfig.base.json",
    "tsconfig.check.json", "tsconfig.check-workbench-shell.json",
    "tsconfig.check-testbench-shell.json",
}
DOCS = {
    "docs/DEVELOPMENT_WORKFLOW.md", "docs/IT_SETUP.md", "docs/PUBLIC_DATA_POLICY.md",
    "docs/RELEASE.md", "docs/VAULT_DATA_CONTRACT.md", "docs/VERSIONING.md",
    "docs/RELEASE_EVIDENCE_CONTRACT.md", "docs/RELEASE_REVIEW_SETUP.md", "docs/REBASELINE_CHECKPOINT.md", "docs/WINDOWS_PROVIDER_CURRENT.md",
    "docs/DOCUMENT_DISCOVERY_AND_LINKING.md", "docs/ENGINEERING_IMPORTS.md",
    "docs/GITLAB_WORKSPACE_SETUP.md", "docs/GITHUB_WORKSPACE_SETUP.md", "docs/TESTBENCH_LOCAL_RUNS.md",
    "docs/TOOLSET_DEPLOYMENT.md", "docs/TOOLSET_UPDATE.md",
    "docs/WORKBENCH_NAVIGATION.md", "docs/WORKSPACE_ENROLLMENT.md",
    "docs/WORKSPACE_MANAGEMENT.md", "docs/WINDOWS_HOST_TRUST.md",
    "docs/ABSTRACT_CONCEPT_LIBRARY.md", "docs/CONTROLLED_WINDOWS_OPERATION.md", "docs/ENGINEERING_INTAKE_QUEUE.md",
    "docs/IDENTITY_TRANSITION.md", "docs/LOCAL_INTAKE_PILOT.md", "docs/OFFLINE_ID_PUBLICATION.md",
    "docs/WINDOWS_DURABILITY_PROVIDER.md", "docs/STORAGE_AUTHORITY_AND_AI.md",
}
ACCEPTANCE = {
    "testing/acceptance/register.json", "testing/acceptance/application-write-paths.json",
    "testing/acceptance/windows-durability-routes.json",
    "testing/acceptance/PILOT_RECORD_TEMPLATE.md", "testing/acceptance/README.md",
    "testing/acceptance/RELEASE_REVIEW_PILOT.md",
}
PREFIXES = (
    "tools/", "scripts/", ".github/workflows/", "governance/ai/",
    "governance/language/", "governance/schemas/", "docs/product-definition/",
    "docs/distribution/", "docs/development/", "docs/history/", "testing/fixtures/", "testing/oracles/", "testing/policy/",
)
# Transitional rules needed by the independent build; not a history export.
EXACT = TOP | DOCS | ACCEPTANCE | {
    "governance/RULESET.md", "governance/register/rules-register.csv",
    "governance/concepts/candidate.json", "governance/concepts/identities.json", "governance/concepts/candidate.sysml",
    "testing/README.md", "testing/requirements.txt",
}
REQUIRED = {
    ".nvmrc", "package.json", "package-lock.json", "tsconfig.check.json",
    "docs/IT_SETUP.md", "docs/VAULT_DATA_CONTRACT.md",
    "docs/GITHUB_WORKSPACE_SETUP.md", "docs/GITLAB_WORKSPACE_SETUP.md",
    "scripts/github-workspace.mjs", "scripts/gitlab-workspace.mjs", "scripts/git-workspace-provider.mjs", "scripts/git-workspace-binding.mjs", "scripts/git-workspace-binding-trust.mjs",
    "docs/distribution/README_IT_SOURCE.md", "docs/product-definition/03_Requirements.md",
    "governance/RULESET.md", "governance/register/rules-register.csv",
    "governance/concepts/candidate.json", "governance/concepts/identities.json", "governance/concepts/candidate.sysml",
    "scripts/package-it-source.py", "scripts/check-public-data.py",
    "scripts/release-evidence.mjs", "scripts/release-evidence.test.mjs", "docs/RELEASE_EVIDENCE_CONTRACT.md",
    "scripts/release-post-merge.mjs", "scripts/release-post-merge.test.mjs",
    "scripts/release-archive.mjs", "scripts/release-archive.test.mjs",
    "scripts/release-disposition.mjs", "scripts/release-erp-review.mjs",
    "scripts/release-impact-review.mjs", "scripts/release-impact-review.test.mjs",
    "scripts/release-eco-scope.mjs", "scripts/release-eco-scope.test.mjs",
    "scripts/release-eco-accountability.mjs", "scripts/release-eco-accountability.test.mjs",
    "scripts/release-eco-concurrency.mjs", "scripts/release-eco-concurrency.test.mjs",
    "scripts/release-flow-continuity.mjs", "scripts/release-flow-continuity.test.mjs",
    "scripts/release-readiness.mjs", "scripts/release-concurrency-evidence.mjs",
    "scripts/release-review-host.mjs", "docs/RELEASE_REVIEW_SETUP.md",
    "testing/acceptance/RELEASE_REVIEW_PILOT.md",
    "scripts/check-acceptance.mjs", "testing/acceptance/register.json",
    "scripts/vault-checkpoint.mjs", "scripts/vault-checkpoint.test.mjs", "scripts/pilot-upgrade-compatibility.mjs",
    "testing/requirements.txt", "tools/importer/build.mjs", "tools/workbench/build.mjs",
    "tools/testbench/build.mjs", "tools/importer/dist/mdse_importer.html",
    "tools/workbench/dist/mdse_workbench.html", "tools/core/src/workspace_coordination.ts",
}
# Some historical native investigation scripts require an original Git checkout.
# Keep their source for inspection; no history-dependent qualification is implied.
DENIED_SEGMENTS = {".git", ".obsidian", ".mdse", "_ops", "private", "evidence", "node_modules", "__pycache__"}
DENIED_SUFFIXES = {".qea", ".qeax", ".eap", ".eapx", ".xlsx", ".xlsm", ".pem", ".key", ".pfx", ".p12", ".node", ".zip", ".pyc"}
def require(ok, detail):
    if not ok:
        raise ValueError(detail)

def safe_path(name):
    require(isinstance(name, str) and name and "\\" not in name and not name.startswith("/"), "unsafe archive path")
    parts = name.split("/")
    for part in parts:
        require(part not in ("", ".", "..") and not re.search(r'[<>:"|?*\x00-\x1f]', part)
                and not part.endswith((".", " ")) and not re.match(r"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)", part, re.I),
                "unsafe archive path")
    return name

def allowed(name):
    safe_path(name)
    if any(p.casefold() in DENIED_SEGMENTS or p.casefold().startswith(".env") for p in name.split("/")):
        return False
    if Path(name).suffix.casefold() in DENIED_SUFFIXES:
        return False
    return name in EXACT or name.startswith(PREFIXES)

def check_names(names):
    seen = {}
    files = set()
    for name in names:
        safe_path(name)
        require(name not in files, "duplicate archive entry")
        files.add(name)
        parts = name.split("/")
        for i in range(1, len(parts)+1):
            item = "/".join(parts[:i])
            key = unicodedata.normalize("NFKC", item).casefold()
            require(key not in seen or seen[key] == item, "archive path alias")
            seen[key] = item
    for name in files:
        parts = name.split("/")
        require(not any("/".join(parts[:i]) in files for i in range(1,len(parts))), "archive file/directory collision")

def digest(data):
    return hashlib.sha256(data).hexdigest()

def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])

def screen_module():
    spec = importlib.util.spec_from_file_location("mdse_public_screen", ROOT/"scripts/check-public-data.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

def entry(name, executable=False):
    info = zipfile.ZipInfo(name, date_time=(1980,1,1,0,0,0))
    info.create_system = 3
    info.external_attr = (stat.S_IFREG | (0o755 if executable else 0o644)) << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    return info

def inspect_archive(z):
    infos = z.infolist()
    require(0 < len(infos) <= 10000, "archive entry count outside limit")
    check_names([i.filename for i in infos])
    require(all(not i.is_dir() and stat.S_ISREG(i.external_attr >> 16) and not i.flag_bits & 1
                and 0 <= i.file_size <= MAX_FILE for i in infos), "nonregular, encrypted or oversized entry")
    require(sum(i.file_size for i in infos) <= MAX_TOTAL, "archive exceeds total limit")
    require(MANIFEST in z.namelist(), "manifest missing")
    require(z.getinfo(MANIFEST).file_size <= 4*1024*1024, "manifest exceeds limit")
    raw = z.read(MANIFEST)
    m = json.loads(raw.decode("utf-8"))
    require(isinstance(m, dict) and m.get("schema")==1 and m.get("kind")=="mdse-it-source-candidate"
            and m.get("productionApproved") is False and m.get("desktopQualified") is False
            and re.fullmatch(r"[a-f0-9]{40}", m.get("sourceCommit","")) and re.fullmatch(r"\d+\.\d+\.\d+",m.get("release","")),
            "invalid source candidate manifest")
    rows = m.get("files")
    require(isinstance(rows,list) and rows and all(isinstance(row,dict) for row in rows),"invalid file inventory")
    names = [row.get("path") for row in rows]
    require(all(isinstance(name,str) and allowed(name) for name in names),"path outside source distribution")
    check_names(names)
    require(names==sorted(names) and set(names)==set(z.namelist())-{MANIFEST} and REQUIRED.issubset(names),"source inventory or required files mismatch")
    for row in rows:
        data=z.read(row["path"])
        require(row.get("bytes")==len(data) and row.get("sha256")==digest(data),"source file hash mismatch")
    pkg=json.loads(z.read("package.json"))
    lock=json.loads(z.read("package-lock.json"))
    require(pkg.get("version")==m["release"] and lock.get("version")==m["release"],"source version mismatch")
    return m

def verify_archive(archive, extract=None):
    with zipfile.ZipFile(archive,"r") as z:
        m=inspect_archive(z)
        if extract is not None:
            dest=Path(extract).absolute()
            require(not dest.exists() and not dest.is_symlink(),"extract to a new directory")
            dest.mkdir(parents=False)
            # All entries were validated before creation. Never overwrite.
            for info in z.infolist():
                target=dest.joinpath(*info.filename.split("/"))
                target.parent.mkdir(parents=True,exist_ok=True)
                with target.open("xb") as stream:
                    stream.write(z.read(info))
                if os.name!="nt" and info.external_attr>>16 & 0o111:
                    target.chmod(0o755)
    return m

def build(archive, denylist=None):
    archive=Path(archive).absolute()
    parent=archive.parent.resolve(strict=True)
    archive=parent/archive.name
    require(ROOT not in archive.parents and not archive.exists() and not archive.is_symlink(),"use a new ZIP outside source checkout")
    require(not git("status","--porcelain","--untracked-files=all"),"clean committed checkout required")
    source=git("rev-parse","HEAD").decode().strip()
    scanner=screen_module()
    terms=scanner.load_terms(ROOT,denylist)
    all_entries=[]
    for raw in git("ls-tree","-rz",source).split(b"\0"):
        if not raw:
            continue
        meta,name=raw.split(b"\t",1)
        name=name.decode("utf-8")
        if not allowed(name):
            continue
        mode,kind,oid=meta.split()
        require(kind==b"blob" and mode in (b"100644",b"100755"),"nonregular source entry")
        all_entries.append((name,mode,oid.decode()))
    all_entries.sort()
    check_names([e[0] for e in all_entries]+[MANIFEST])
    require(REQUIRED.issubset({e[0] for e in all_entries}),"required build input missing")
    rows=[]
    total=0
    release=None
    created=False
    try:
        with zipfile.ZipFile(archive,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
            created=True
            for name,mode,oid in all_entries:
                size=int(git("cat-file","-s",oid))
                require(0<=size<=MAX_FILE and total+size<=MAX_TOTAL,"source size limit")
                data=git("cat-file","blob",oid)
                require(len(data)==size and scanner.inspect(name,data,terms) is None,"source disclosure screening held")
                total+=size
                if name=="package.json":
                    release=json.loads(data)["version"]
                z.writestr(entry(name,mode==b"100755"),data)
                rows.append({"path":name,"bytes":size,"sha256":digest(data)})
            manifest={"schema":1,"kind":"mdse-it-source-candidate","release":release,"sourceCommit":source,
                      "desktopQualified":False,"productionApproved":False,"privateDenylistUsed":bool(terms),
                      "files":rows}
            z.writestr(entry(MANIFEST),json.dumps(manifest,indent=2,ensure_ascii=False).encode("utf-8")+b"\n")
        checked=verify_archive(archive)
        require(checked["sourceCommit"]==source and git("rev-parse","HEAD").decode().strip()==source,"source changed during assembly")
        return checked
    except Exception:
        if created:
            archive.unlink()
        raise

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    subs=parser.add_subparsers(dest="command",required=True)
    b=subs.add_parser("build");b.add_argument("archive");b.add_argument("--private-denylist")
    v=subs.add_parser("verify");v.add_argument("archive");v.add_argument("--extract")
    args=parser.parse_args()
    try:
        m=build(args.archive,args.private_denylist) if args.command=="build" else verify_archive(args.archive,args.extract)
        print(json.dumps({"sourceCommit":m["sourceCommit"],"release":m["release"],"files":len(m["files"]),
                          "archiveSha256":digest(Path(args.archive).read_bytes()),"productionApproved":False,
                          "humanConfidentialityReviewRequired":True}))
        return 0
    except Exception as e:
        # Do not expose private path names, file contents or disclosure terms.
        print("IT source package held: "+(str(e) if type(e) is ValueError else type(e).__name__),file=sys.stderr)
        return 1
if __name__=="__main__":
    sys.exit(main())
