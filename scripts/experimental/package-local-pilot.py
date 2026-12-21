"""Assemble a disposable local pilot from a matching starter and CI artifacts.
No vault, inventory, or engineering data is accepted as input.
"""
import argparse, hashlib, json, posixpath, re, stat, zipfile
from pathlib import Path

def sha(b): return hashlib.sha256(b).hexdigest()
def require(ok, message):
    if not ok: raise ValueError(message)
def inventory(z):
    found = {}
    for x in z.infolist():
        n = x.filename
        require(not n.startswith("/") and all(p not in ("", ".", "..") for p in n.rstrip("/").split("/")) and not re.search(r"[\\:\x00-\x1f]", n) and not stat.S_ISLNK(x.external_attr >> 16), "Invalid ZIP member")
        require(n.rstrip("/").lower() not in found, "Duplicate ZIP member")
        found[n.rstrip("/").lower()] = n
    return {n:z.read(n) for n in found.values()}
def verify(files, manifest):
    expected = {f["path"] for f in manifest["files"]}
    require(len(expected)==len(manifest["files"]) and expected=={k for k in files if not k.endswith("/") and k!="package-manifest.json"}, "Runtime inventory mismatch")
    for f in manifest["files"]:
        b=files[f["path"]]; require(len(b)==f["bytes"] and sha(b)==f["sha256"], "Runtime hash mismatch")
def collect(source, overlay):
    scripts="intake-queue document-register review-workbook row-review import-preview vault-context managed-receipt edit-roundtrip edit-workbook edit-word stakeholder-publication pilot-workspace pilot-start".split()
    if (source/"scripts/experimental/pilot-action.mjs").is_file(): scripts.append("pilot-action")
    pending=["scripts/experimental/"+s+".mjs" for s in scripts]
    files={}
    pattern=re.compile(r"""['"]((?:\.\.?/)[^'"\n]+?\.(?:mjs|js|ts|html|json))['"]""")
    while pending:
        name=pending.pop()
        if name in files: continue
        require(name.startswith(("scripts/experimental/","tools/core/src/","tools/importer/src/","tools/workbench/src/","governance/schemas/")), "Unexpected companion dependency "+name)
        p=(overlay if name=="scripts/experimental/pilot-start.mjs" else source)/name
        b=p.read_bytes(); files[name]=b
        if name.endswith((".mjs",".js",".ts")):
            for ref in pattern.findall(b.decode()):
                dep=posixpath.normpath(posixpath.join(posixpath.dirname(name),ref))
                if (source/dep).is_file(): pending.append(dep)
    return files
def main():
    p=argparse.ArgumentParser(description=__doc__)
    for a in ("starter","operational","source","overlay","output"): p.add_argument(a,type=Path)
    p.add_argument("--companion-commit",required=True); a=p.parse_args()
    require(re.fullmatch("[0-9a-f]{40}",a.companion_commit), "Use exact companion commit")
    with zipfile.ZipFile(a.starter) as z: starter=inventory(z)
    with zipfile.ZipFile(a.operational) as z: runtime=inventory(z)
    old={k[8:]:v for k,v in starter.items() if k.startswith("Toolset/") and k!="Toolset/"}
    om=json.loads(old["package-manifest.json"]); nm=json.loads(runtime["package-manifest.json"])
    verify(old,om);verify(runtime,nm)
    require(om["release"]==nm["release"] and nm["productionApproved"] is False and all(runtime[k]==old[k] for k in runtime if k!="package-manifest.json"),"Different runtime; do not repurpose this starter")
    source_manifest=json.loads((a.source/"package-manifest.json").read_bytes())
    require(source_manifest["sourceCommit"]==nm["sourceCommit"],"Source/operational provenance mismatch")
    companion=collect(a.source,a.overlay)
    source_index={f["path"]:f for f in source_manifest["files"]}
    for name,b in companion.items():
        if name=="scripts/experimental/pilot-start.mjs": continue
        f=source_index[name];require(sha(b)==f["sha256"] and len(b)==f["bytes"],"Source checksum mismatch "+name)
    companion["README.md"]=(a.overlay/"docs/LOCAL_INTAKE_PILOT.md").read_bytes()
    companion["ENGINEERING_INTAKE_QUEUE.md"]=(a.overlay/"docs/ENGINEERING_INTAKE_QUEUE.md").read_bytes()
    companion["package.json"]=b'{"name":"mdse-local-intake-pilot","private":true,"engines":{"node":">=22.18.0"}}\n'
    m={"schema":"mdse-local-pilot-companion/0.1","baseSourceCommit":nm["sourceCommit"],"companionSourceCommit":a.companion_commit,"productionApproved":False,"files":[{"path":k,"bytes":len(b),"sha256":sha(b)} for k,b in sorted(companion.items())]}
    companion["pilot-manifest.json"]=(json.dumps(m,indent=2)+"\n").encode()
    allowed={"Backups/","CREATE-LOCAL-VAULT.cmd","Datasheets/","Design Files/","Documents/","Drawings/","Intake/","Redlines/","Regulations/","START HERE.txt","Setup/","Setup/VAULT-FOLDER-LIST.txt","Setup/initialize-local-vault.mjs","Setup/vault-folders.json","Source Archive/","Sourcing/","Validation/","Work/"}
    root={k:b for k,b in starter.items() if not k.startswith("Toolset/")}
    require(set(root)==allowed,"Unexpected starter root entry")
    h=root["Setup/initialize-local-vault.mjs"];require(h.count(om["sourceCommit"].encode())==1,"Setup pin missing")
    root["Setup/initialize-local-vault.mjs"]=h.replace(om["sourceCommit"].encode(),nm["sourceCommit"].encode())
    h=root["START HERE.txt"].decode().replace(om["sourceCommit"]+" (consolidated main)",nm["sourceCommit"]+" (CI development candidate; same runtime payload)").replace("Node.js 22+","Node.js 22.18+").replace("Toolset is the original validated operational archive's file tree, unchanged.","Toolset runtime payload is byte-identical to the prior starter; manifest provenance updated.")
    root["START HERE.txt"]=(h+"\nINTAKE PILOT (experimental)\nAfter setup, run START-INTAKE-PILOT.cmd. Enter an evaluation reviewer label.\nThe private register and queue are initialized outside Vault. See PilotTools\\README.md.\nNo AI calls or automatic vault writes. Synthetic/disposable data only.\n").encode()
    root["START-INTAKE-PILOT.cmd"]=b'@echo off\r\nnode "%~dp0PilotTools\\scripts\\experimental\\pilot-start.mjs" "%~dp0."\r\nif errorlevel 1 (\r\n pause\r\n exit /b 1\r\n)\r\nstart "" "%~dp0Intake\\Pilot\\Reviews"\r\npause\r\n'
    with zipfile.ZipFile(a.output,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for k,b in sorted({**root,**{"Toolset/"+k:v for k,v in runtime.items()},**{"PilotTools/"+k:v for k,v in companion.items()}}.items()):z.writestr(k,b)
    print(f"Packaged {len(runtime)-1} runtime files and {len(companion)-1} companion files")
if __name__=="__main__":main()
