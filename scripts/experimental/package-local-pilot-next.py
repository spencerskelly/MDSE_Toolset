"""Build separate new-workspace and existing-workspace evaluation archives.
Only trusted blank starter + paired CI source/runtime inputs; no live vault.
"""
import argparse, hashlib, importlib.util, json, re, zipfile
from pathlib import Path

spec=importlib.util.spec_from_file_location("pilot_pack",Path(__file__).with_name("package-local-pilot.py"))
pack=importlib.util.module_from_spec(spec)
spec.loader.exec_module(pack)
require,sha=pack.require,pack.sha

REFRESH=b'''// Supplemental existing-only local evaluation entrypoint. No deployment writes.
import fs from "node:fs";
import path from "node:path";
import {createInterface} from "node:readline/promises";
import {startPilot,verifyPilotCompanion} from "./scripts/experimental/pilot-start.mjs";
try{
 const [arg,...extra]=process.argv.slice(2);if(extra.length)throw Error("Select one existing local workspace");
 verifyPilotCompanion(import.meta.dirname);
 let selected=arg;
 if(!selected){const rl=createInterface({input:process.stdin,output:process.stdout});try{selected=(await rl.question("Existing MDSE workspace folder (contains Vault and Intake): ")).trim().replace(/^"|"$/g,"");}finally{rl.close();}}
 if(!selected||!path.isAbsolute(selected))throw Error("Select an absolute existing workspace path");
 const root=path.resolve(selected),req=path.join(root,"Intake","Pilot","request.json");
 if(!fs.existsSync(req))throw Error("No existing pilot request. This update cannot initialize a workspace.");
 // No reviewer argument: the existing launcher refuses first-time initialization.
 const result=await startPilot(root);
 console.log(JSON.stringify(result,null,2));
 console.log("Select the new Review JSON in Workbench Engineering imports after the approved runtime update.");
}catch(e){console.error("Refresh held: "+e.message);process.exitCode=1;}
'''
START=b'@echo off\r\nnode "%~dp0PilotTools\\scripts\\experimental\\pilot-start.mjs" "%~dp0."\r\nif errorlevel 1 (\r\n pause\r\n exit /b 1\r\n)\r\nstart "" "%~dp0Intake\\Pilot\\Reviews"\r\npause\r\n'
REFRESH_CMD=b'@echo off\r\nnode "%~dp0PilotTools\\refresh-existing.mjs"\r\nif errorlevel 1 (\r\n pause\r\n exit /b 1\r\n)\r\npause\r\n'
ACTION_CMD=b'@echo off\r\nnode "%~dp0PilotTools\\scripts\\experimental\\pilot-action.mjs" --guided\r\nif errorlevel 1 (\r\n pause\r\n exit /b 1\r\n)\r\npause\r\n'

def git_blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def load_archive(p):
    with zipfile.ZipFile(p) as z:return pack.inventory(z)
def zipout(path,root,files):
    with zipfile.ZipFile(path,"x",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for k,b in sorted(files.items()):z.writestr(root+"/"+k,b)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("starter","operational","source","local_guide","queue_guide","out"):p.add_argument(name,type=Path)
    p.add_argument("--local-guide-blob",required=True)
    p.add_argument("--queue-guide-blob",required=True)
    a=p.parse_args()
    runtime=load_archive(a.operational);nm=json.loads(runtime["package-manifest.json"])
    pack.verify(runtime,nm)
    require(nm["schema"]==1 and nm["kind"]=="mdse-operational-candidate" and nm["productionApproved"] is False and nm["desktopQualified"] is False,"Only unapproved evaluation runtime")
    release=nm["release"];commit=nm["sourceCommit"]
    require(re.fullmatch(r"\d+\.\d+\.\d+",release) and re.fullmatch(r"[a-f0-9]{40}",commit),"Invalid runtime identity")
    sm=json.loads((a.source/"package-manifest.json").read_bytes())
    require(sm["sourceCommit"]==commit,"CI source and runtime differ")
    companion=pack.collect(a.source,a.source)
    index={f["path"]:f for f in sm["files"]}
    for name,b in companion.items():
        f=index[name];require(sha(b)==f["sha256"] and len(b)==f["bytes"],"Source checksum mismatch "+name)
    for key,guide,expected in [("README.md",a.local_guide,a.local_guide_blob),("ENGINEERING_INTAKE_QUEUE.md",a.queue_guide,a.queue_guide_blob)]:
        b=guide.read_bytes();require(git_blob(b)==expected,"Guide blob mismatch "+key);companion[key]=b
    companion["package.json"]=b'{"name":"mdse-local-intake-pilot","private":true,"engines":{"node":">=22.18.0"}}\n'
    companion["refresh-existing.mjs"]=REFRESH
    m={"schema":"mdse-local-pilot-companion/0.1","baseSourceCommit":commit,"companionSourceCommit":commit,"productionApproved":False,"guideBlobs":{"README.md":a.local_guide_blob,"ENGINEERING_INTAKE_QUEUE.md":a.queue_guide_blob},"files":[{"path":k,"bytes":len(b),"sha256":sha(b)} for k,b in sorted(companion.items())]}
    companion["pilot-manifest.json"]=(json.dumps(m,indent=2)+"\n").encode()
    common={**{"Toolset/"+k:v for k,v in runtime.items()},**{"PilotTools/"+k:v for k,v in companion.items()}}
    # Strict blank scaffold allowlist. Never accept a populated folder or vault.
    starter=load_archive(a.starter);old={k[8:]:v for k,v in starter.items() if k.startswith("Toolset/") and k!="Toolset/"}
    om=json.loads(old["package-manifest.json"]);pack.verify(old,om)
    require(tuple(map(int,om["release"].split(".")))<tuple(map(int,release.split("."))),"Expect prior blank starter")
    allowed={"Backups/","CREATE-LOCAL-VAULT.cmd","Datasheets/","Design Files/","Documents/","Drawings/","Intake/","Redlines/","Regulations/","START HERE.txt","Setup/","Setup/VAULT-FOLDER-LIST.txt","Setup/initialize-local-vault.mjs","Setup/vault-folders.json","Source Archive/","Sourcing/","Validation/","Work/"}
    scaffold={k:v for k,v in starter.items() if not k.startswith("Toolset/")}
    require(set(scaffold)==allowed,"Unexpected starter root entry")
    init=scaffold["Setup/initialize-local-vault.mjs"]
    for key,oldv,newv in [("expectedCommit",om["sourceCommit"],commit),("expectedRelease",om["release"],release)]:
        oldline=f"const {key}='{oldv}';".encode();require(init.count(oldline)==1,"Initializer pin missing");init=init.replace(oldline,f"const {key}='{newv}';".encode())
    scaffold["Setup/initialize-local-vault.mjs"]=init
    scaffold["Intake/Returns/"]=b""
    scaffold["Intake/Incoming/"]=b""
    h=scaffold["START HERE.txt"].decode()
    h=h.replace(om["release"],release,1).replace(om["sourceCommit"]+" (consolidated main)",commit+" (paired CI candidate)",1).replace("Node.js 22+","Node.js 22.18+").replace("Toolset is the original validated operational archive's file tree, unchanged.","Toolset is the exact paired development CI operational archive's file tree.")
    h+="\nIT APPROVAL\nCMD launchers require approved Node.js 22.18+. Obsidian and plugins require separate IT review. Do not bypass workstation application controls. With IT permission, the offline Importer HTML may be inspected in an approved browser without Node.js; this does not initialize or qualify the complete vault. Read Toolset/README_IT.md and PilotTools/README.md.\n"
    h+="\nINTAKE PILOT\nRun START-INTAKE-PILOT.cmd after creating the new vault. In Workbench use My work > Intake review, select the new JSON in Intake/Pilot/Reviews. Windows desktop/package smoke remains unqualified; evaluation only. Existing workspace? Use the separate UPDATE archive, never extract this starter over it.\n"
    scaffold["START HERE.txt"]=h.encode();scaffold["START-INTAKE-PILOT.cmd"]=START
    update=f"""MDSE {release} | EXISTING LOCAL EVALUATION WORKSPACE ONLY
CI paired source: {commit}
Synthetic/disposable evaluation only. Not qualified for native Windows/desktop use.
Approved Node.js and launcher execution are required. If IT approval is pending, stop;
do not bypass workstation controls. Read Toolset/README_IT.md and PilotTools/README.md.

1. Extract this archive to a NEW separate short nonsynced folder. Do NOT extract
   into an existing workspace. There is no blank-vault initializer here.
2. Close Obsidian, Importer and all other writers. Back up the original Vault,
   the entire Intake folder (register, queue, review history and request),
   external source folders and the old code. Keep all original paths and UID.
3. With approved Node.js 22.18+ verify runtime:
   node Toolset/scripts/package-integrity.mjs
   Read Toolset/README_IT.md, especially mandatory checkpoint before deployment.
   Existing supported update is preview, verified complete current vault
   checkpoint, explicit reviewed plan, apply. Do not bypass a held operation.
   Update commands are administrative and must be reviewed; Windows native
   deployment is not qualified. Do not overwrite plugins or vault manually.
4. Run REFRESH-EXISTING-INTAKE.cmd from this new directory. Enter the ORIGINAL
   workspace folder containing Vault and Intake/Pilot/request.json. This
   launcher cannot initialize a new workspace. It creates only a new private
   HTML/JSON pair in the original Reviews folder using existing evidence.
5. After an approved matching runtime update, open the original Vault in
   Workbench > My work > Intake review, then select that new JSON. Compare
   historical register sequence, outstanding tasks and retained artifacts.
   Never put review snapshots or company data into the public toolset repo.

If update holds, stop and keep backups, both code versions and all evidence.
The refresh can be evaluated separately; it does not install new plugins or
make changes to engineering records. Use the NEW starter only for a disposable
blank vault. Keep Git disabled for local evaluation.
"""
    launchers={}
    if "scripts/experimental/pilot-action.mjs" in companion:
        launchers["RUN-INTAKE-ACTION.cmd"]=ACTION_CMD
        steps="\nGUIDED ACTION: Save the Workbench action request under the ORIGINAL workspace Intake/Returns (create this private folder if absent). Run RUN-INTAKE-ACTION.cmd, enter the original workspace and the request filename, inspect the preview, and type APPLY only when ready. The launcher refreshes the review after a successful action. Enter OBSERVE to register an exact source version, RECEIPT to reconcile a completed native import to an observed version, PROPOSALS to prepare reviewed data for native impact review, ASSESS to review source coverage, DISPOSITION to record retention advice, or IDENTITY-TEMPLATE / IDENTIFY for reviewed identity and protection metadata. No AI is called.\n"
        scaffold["START HERE.txt"]+=steps.encode()
        update+=steps
    a.out.mkdir(parents=True,exist_ok=True)
    fresh_name=f"MDSE_{release}_Local_Intake_Starter";update_name=f"MDSE_{release}_Local_Intake_Update"
    zipout(a.out/(fresh_name+".zip"),fresh_name,{**scaffold,**common,**launchers})
    zipout(a.out/(update_name+".zip"),update_name,{**common,**launchers,"START HERE.txt":update.encode(),"REFRESH-EXISTING-INTAKE.cmd":REFRESH_CMD})
    print(f"Two evaluation ZIPs: {len(runtime)-1} exact runtime files, {len(companion)-1} companion files each")
if __name__=="__main__":main()
