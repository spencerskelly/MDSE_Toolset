#!/usr/bin/env python3
"""Assemble a bounded development evidence ZIP, never a release approval."""
import argparse
import hashlib
import importlib.metadata
import importlib.util
import json
import os
from pathlib import Path
import platform
import re
import stat
import subprocess
import sys
import zipfile

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("source_package", ROOT/"scripts/package-it-source.py")
source_package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(source_package)
MANIFEST = "qualification-manifest.json"
FILES = {"README.md", "development-evidence.json", "acceptance-status.json",
         "dependency-inventory.json", "sbom.cdx.json", "operational-package-manifest.json",
         "it-source-package-manifest.json", "security-review.json"}
VENDOR = {
    "templater-obsidian": ("AGPL-3.0", "https://github.com/SilentVoid13/Templater/releases"),
    "obsidian-git": ("MIT", "https://github.com/Vinzent03/obsidian-git/releases"),
    "advanced-canvas": ("GPL-3.0", "https://github.com/Developer-Mike/obsidian-advanced-canvas/releases"),
    "inkling": ("MIT", "https://github.com/Bluewolf135/Inkling/releases"),
}
EMBEDDED = (
    ("sql.js","1.17.0","MIT","tools/core/vendor/sqljs/sql-wasm.js"),
    ("qrcode-generator","1.5.2","MIT","tools/core/vendor/qrcode-generator/qrcode.js"),
    ("d3-dag","2.0.0","MIT","tools/workbench/src/dag_lib.ts"),
    ("d3-array","3.2.5","ISC","tools/workbench/src/dag_lib.ts"),
    ("javascript-lp-solver","1.0.3","Unlicense","tools/workbench/src/dag_lib.ts"),
    ("quadprog","2.0.0","MIT","tools/workbench/src/dag_lib.ts"),
    ("stringify-object","7.0.0","BSD-2-Clause","tools/workbench/src/dag_lib.ts"),
)
# Deliberately not a claim that a minified third-party plugin has no transitive
# components. License and vulnerability review remain open.
OPEN = ["independent-parser", "native-platform-qualification", "windows-zip-extraction",
        "production-windows-provider", "actual-obsidian-and-target-persistence",
        "private-populated-vault-upgrade-and-redlines", "internal-gitlab-two-user-approval",
        "complete-third-party-dependency-and-license-review", "vulnerability-review",
        "it-and-engineering-authorization"]
CHECKS = ["source-unit-type-browser-fixture-regression", "generated-artifact-consistency",
          "generic-public-data-screen", "linux-operational-package-smoke",
          "it-source-zip-and-extracted-build"]
def require(ok, message):
    if not ok:
        raise ValueError(message)
def data(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True)+"\n").encode("utf-8")
def read_json(p):
    return json.loads(Path(p).read_bytes())
def digest(b):
    return hashlib.sha256(b).hexdigest()
def filehash(p):
    with Path(p).open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()
def git(*args):
    return subprocess.check_output(["git","-C",str(ROOT),*args],text=True).strip()
def cmd(*args):
    return subprocess.check_output(args,cwd=ROOT,text=True).strip()

def dependencies(root, source, release):
    lock=read_json(root/"package-lock.json")
    require(lock["version"]==release,"dependency lock version mismatch")
    rows=[]
    for name,item in sorted(lock["packages"].items()):
        if not name:
            continue
        require(name.startswith("node_modules/") and item.get("version") and item.get("integrity"),"unidentified npm dependency")
        rows.append({"name":name.removeprefix("node_modules/"),"version":item["version"],"scope":"development",
                     "source":"npm-lock","licenseReported":item.get("license","unknown"),"integrity":item["integrity"]})
    vendor_root=root/"tools/base-vault/vendor"
    require({p.name for p in vendor_root.iterdir() if p.is_dir()}==set(VENDOR),"vendored plugin inventory changed; review coverage")
    for name,(license_id,url) in sorted(VENDOR.items()):
        d=vendor_root/name
        manifest=read_json(d/"manifest.json")
        require(manifest["id"]==name and manifest.get("version"),"vendored plugin identity mismatch")
        rows.append({"name":name,"version":manifest["version"],"scope":"runtime","source":"vendored-plugin",
                     "licenseReported":license_id,"upstream":url,"coverage":"plugin bundle only; transitive dependencies unverified",
                     "files":[{"path":str(p.relative_to(root).as_posix()),"sha256":filehash(p)} for p in sorted(d.iterdir()) if p.is_file()]})
    for name,version,license_id,rel in EMBEDDED:
        files=[rel]
        if name=="sql.js":
            files.append("tools/core/vendor/sqljs/sql-wasm.wasm")
        rows.append({"name":name,"version":version,"scope":"runtime","source":"declared-vendored-library",
                     "licenseReported":license_id,"coverage":"declared source pin; not independent upstream attestation",
                     "files":[{"path":p,"sha256":filehash(root/p)} for p in files]})
    vendor_files=[{"path":p.relative_to(root).as_posix(),"sha256":filehash(p)}
                  for d in ("tools/base-vault/vendor","tools/core/vendor","tools/workbench/vendor")
                  for p in sorted((root/d).rglob("*")) if p.is_file()]
    python_packages=sorted({(d.metadata["Name"],d.version) for d in importlib.metadata.distributions() if d.metadata.get("Name")})
    require(all(re.fullmatch(r"[A-Za-z0-9_.-]+",n) and len(v)<=128 and re.fullmatch(r"[A-Za-z0-9_.!+-]+",v) for n,v in python_packages),"unexpected Python package metadata")
    # Current interpreter environment, not a declared Python lock or runtime dependency graph.
    inventory={"schema":1,"sourceCommit":source,"coverage":"partial; npm lock and declared vendor inventory; embedded plugin dependencies and Python lock incomplete",
               "components":rows,"vendoredFiles":vendor_files,
               "pythonEnvironment":[{"name":n,"version":v} for n,v in python_packages],
               "pythonEnvironmentScope":"observed development runner; not a lockfile"}
    components=[]
    for i,row in enumerate(rows):
        c={"type":"library" if row["source"]!="vendored-plugin" else "application",
           "bom-ref":"component-"+str(i+1),"name":row["name"],"version":row["version"],
           "scope":"required" if row["scope"]=="runtime" else "excluded",
           "properties":[{"name":"mdse:inventory-source","value":row["source"]},
                         {"name":"mdse:reported-license","value":row["licenseReported"]},
                         {"name":"mdse:usage","value":row["scope"]}]}
        if row.get("upstream"):
            c["externalReferences"]=[{"type":"website","url":row["upstream"]}]
        components.append(c)
    bom={"bomFormat":"CycloneDX","specVersion":"1.5","version":1,
         "metadata":{"component":{"type":"application","name":"MDSE Toolset","version":release,"bom-ref":"mdse"},
                     "properties":[{"name":"mdse:sourceCommit","value":source},{"name":"mdse:coverage","value":"partial, not an independently validated complete dependency graph"}]},
         "components":components,
         "compositions":[{"aggregate":"incomplete","assemblies":["mdse"]}]}
    return inventory,bom

def acceptance_status(reg,source):
    rows=reg.get("rows",[])
    require(reg.get("schema")==1 and len(rows)==26 and {r.get("id") for r in rows}=={"AC-%03d"%i for i in range(1,27)},"acceptance baseline incomplete")
    out=[]
    for r in rows:
        recorded=r["acceptance"]
        require(recorded in ("pending","blocked","passed","failed"),"invalid acceptance status")
        # An earlier reviewed source can be useful evidence, but never transfer a pass.
        current="pending" if recorded=="passed" else recorded
        out.append({"id":r["id"],"area":r["area"],"level":r["level"],"implementation":r["implementation"],
                    "recordedAcceptance":recorded,"candidateAcceptance":current})
    return {"schema":1,"sourceCommit":source,"registerReviewedSource":reg["reviewedSource"],
            "rows":out,"gateCount":26,"candidatePassed":0,"readyForPilot":False,"readyForProduction":False,
            "note":"Development evidence does not qualify acceptance gates; independently reviewed acceptance records required."}

def verify(archive):
    with zipfile.ZipFile(archive) as z:
        infos=z.infolist()
        require(len(infos)==len(FILES)+1 and {i.filename for i in infos}==FILES|{MANIFEST},"unexpected or missing qualification file")
        require(all(stat.S_ISREG(i.external_attr>>16) and not i.flag_bits&1 and i.file_size<=16*1024*1024 for i in infos),"unsafe qualification ZIP entry")
        require(sum(i.file_size for i in infos)<=64*1024*1024,"qualification ZIP exceeds limit")
        m=json.loads(z.read(MANIFEST))
        require(m.get("schema")==1 and m.get("kind")=="mdse-qualification-evidence-candidate" and m.get("productionApproved") is False
                and m.get("qualificationComplete") is False and re.fullmatch(r"[a-f0-9]{40}",m.get("sourceCommit",""))
                and re.fullmatch(r"\d+\.\d+\.\d+",m.get("release","")),"invalid qualification manifest")
        rows=m.get("files",[])
        require([r["path"] for r in rows]==sorted(FILES),"qualification inventory mismatch")
        for row in rows:
            b=z.read(row["path"])
            require(row["bytes"]==len(b) and row["sha256"]==digest(b),"qualification file hash mismatch")
        evidence=json.loads(z.read("development-evidence.json"))
        require(evidence["sourceCommit"]==m["sourceCommit"] and evidence["release"]==m["release"] and
                evidence["productionApproved"] is False and evidence["fullQualificationRun"] is False and
                evidence["openQualificationGates"]==OPEN and evidence["developmentChecks"]==CHECKS,"invalid development scope")
        for name in ("operational-package-manifest.json","it-source-package-manifest.json"):
            item=json.loads(z.read(name))
            require(item["sourceCommit"]==m["sourceCommit"] and item["release"]==m["release"] and item["productionApproved"] is False,"distribution source mismatch")
        require(evidence.get("operationalManifestSha256")==digest(z.read("operational-package-manifest.json")),"operational manifest digest mismatch")
        require(re.fullmatch(r"[a-f0-9]{64}",evidence.get("itSourceZipSha256","")),"missing IT source archive digest")
        ac=json.loads(z.read("acceptance-status.json"))
        require(ac["sourceCommit"]==m["sourceCommit"] and ac["gateCount"]==26 and len(ac["rows"])==26 and ac["candidatePassed"]==0
                and {r.get("id") for r in ac["rows"]}=={"AC-%03d"%i for i in range(1,27)}
                and all(r["candidateAcceptance"] in ("pending","blocked","failed") for r in ac["rows"]) and ac["readyForProduction"] is False and ac["readyForPilot"] is False,"acceptance status mismatch")
        security=json.loads(z.read("security-review.json"))
        require(security["sourceCommit"]==m["sourceCommit"] and security["vulnerabilityReview"]=="not-run" and security["licenseReview"]=="pending" and security["sbomCoverage"]=="partial","unsupported security claim")
        inventory=json.loads(z.read("dependency-inventory.json"))
        bom=json.loads(z.read("sbom.cdx.json"))
        require(inventory["sourceCommit"]==m["sourceCommit"] and bom["bomFormat"]=="CycloneDX" and len(bom["components"])==len(inventory["components"]),"dependency inventory mismatch")
        return m

def verify_pair(archive, operational, it_zip):
    """Verify both separately supplied deliverables using trusted source tools."""
    m=verify(archive)
    with zipfile.ZipFile(archive) as z:
        evidence=json.loads(z.read("development-evidence.json"))
        op_expected=z.read("operational-package-manifest.json")
        it_expected=z.read("it-source-package-manifest.json")
    # Never execute a verifier from the supplied operational package.
    op_root=Path(operational).absolute()
    require(not op_root.is_symlink() and op_root.is_dir(),"operational package must be an extracted directory")
    subprocess.run(["node","--input-type=module","-e",
                    'import {verifyOperationalPackage} from "./scripts/package-integrity.mjs"; verifyOperationalPackage(process.argv[1]);',
                    str(op_root)],cwd=ROOT,check=True,timeout=120,capture_output=True)
    require((op_root/"package-manifest.json").read_bytes()==op_expected,"operational companion manifest mismatch")
    require(filehash(it_zip)==evidence["itSourceZipSha256"],"IT source companion archive hash mismatch")
    it=source_package.verify_archive(it_zip)
    require(it["sourceCommit"]==m["sourceCommit"] and it["release"]==m["release"],"IT source companion pin mismatch")
    with zipfile.ZipFile(it_zip) as z:
        require(z.read(source_package.MANIFEST)==it_expected,"IT source companion manifest mismatch")
    return m

def build(out,operational,it_zip):
    require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("GITHUB_WORKFLOW")=="Development validation"
            and os.environ.get("GITHUB_JOB")=="validate","run only after development validation steps")
    source=git("rev-parse","HEAD")
    trigger=os.environ.get("GITHUB_SHA","")
    require(re.fullmatch(r"[a-f0-9]{40}",trigger) and (source==trigger or git("rev-list","--parents","-n","1",source)==source+" "+trigger),"candidate source ancestry mismatch")
    require(not git("status","--porcelain","--untracked-files=all"),"clean paired source required")
    release=read_json(ROOT/"package.json")["version"]
    op_bytes=(Path(operational)/"package-manifest.json").read_bytes()
    op=json.loads(op_bytes)
    it=source_package.verify_archive(it_zip)
    with zipfile.ZipFile(it_zip) as z:
        it_bytes=z.read(source_package.MANIFEST)
    for m in (op,it):
        require(m["sourceCommit"]==source and m["release"]==release and m["productionApproved"] is False,"distribution source mismatch")
    # The caller's prior package verification step supplies the operational
    # manifest; no claim of a Windows ZIP or independent production approval.
    run=os.environ.get("GITHUB_RUN_ID","")
    attempt=os.environ.get("GITHUB_RUN_ATTEMPT","")
    require(run.isdigit() and attempt.isdigit(),"missing CI run identity")
    evidence={"schema":1,"sourceCommit":source,"triggerCommit":trigger,"release":release,
              "runId":run,"runAttempt":attempt,"workflow":"Development validation",
              "host":{"os":platform.system(),"architecture":platform.machine(),"python":platform.python_version(),"node":cmd("node","--version"),"npm":cmd("npm","--version")},
              "developmentChecks":CHECKS,"openQualificationGates":OPEN,
              "itSourceZipSha256":filehash(it_zip),"operationalManifestSha256":filehash(Path(operational)/"package-manifest.json"),
              "fullQualificationRun":False,"productionApproved":False,
              "note":"Workflow step-order observation, not a signed attestation. Verify actual CI results and exact source before relying on it."}
    inventory,bom=dependencies(ROOT,source,release)
    security={"schema":1,"sourceCommit":source,"vulnerabilityReview":"not-run","licenseReview":"pending","sbomCoverage":"partial",
              "confidentialityReview":"generic automated screening only; independent human review required",
              "publisherTrust":"pending","pythonDependencyLock":"pending",
              "note":"No claim of zero vulnerabilities. Review npm, Python, vendored libraries and plugin bundles, native/toolchain and runtime dependencies independently."}
    files={"development-evidence.json":data(evidence),"acceptance-status.json":data(acceptance_status(read_json(ROOT/"testing/acceptance/register.json"),source)),
           "dependency-inventory.json":data(inventory),"sbom.cdx.json":data(bom),"security-review.json":data(security),
           "operational-package-manifest.json":op_bytes,"it-source-package-manifest.json":it_bytes,
           "README.md":(ROOT/"docs/distribution/README_QUALIFICATION.md").read_bytes()}
    out=Path(out).absolute();out=out.parent.resolve(strict=True)/out.name
    require(ROOT not in out.parents and not out.exists() and not out.is_symlink(),"use a new external ZIP")
    manifest={"schema":1,"kind":"mdse-qualification-evidence-candidate","release":release,"sourceCommit":source,
              "qualificationComplete":False,"productionApproved":False,
              "files":[{"path":n,"bytes":len(b),"sha256":digest(b)} for n,b in sorted(files.items())]}
    created=False
    try:
        with zipfile.ZipFile(out,"x",compression=zipfile.ZIP_DEFLATED) as z:
            created=True
            for n,b in sorted(files.items()):
                z.writestr(source_package.entry(n),b)
            z.writestr(source_package.entry(MANIFEST),data(manifest))
        verify_pair(out,operational,it_zip)
        return manifest
    except Exception:
        if created:
            out.unlink()
        raise

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    b=sub.add_parser("build");b.add_argument("archive");b.add_argument("--operational",required=True);b.add_argument("--it-source",required=True)
    v=sub.add_parser("verify");v.add_argument("archive");v.add_argument("--operational");v.add_argument("--it-source")
    args=p.parse_args()
    try:
        require(bool(args.operational)==bool(args.it_source),"supply both companion packages or neither")
        paired=bool(args.operational)
        m=build(args.archive,args.operational,args.it_source) if args.command=="build" else (verify_pair(args.archive,args.operational,args.it_source) if paired else verify(args.archive))
        print(json.dumps({"sourceCommit":m["sourceCommit"],"release":m["release"],"archiveSha256":filehash(args.archive),"companionPackagesVerified":paired,
                          "files":len(m["files"]),"qualificationComplete":False,"productionApproved":False}))
        return 0
    except Exception as e:
        print("Qualification evidence held: "+(str(e) if type(e) is ValueError else type(e).__name__),file=sys.stderr)
        return 1
if __name__=="__main__":
    sys.exit(main())
