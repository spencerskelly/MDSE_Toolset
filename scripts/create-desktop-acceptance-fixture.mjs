/* Create a NEW disposable desktop fixture. Never accepts an existing vault.
 * Synthetic notes and BOM only; local Git remote, no network. */
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,readdirSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const repo=fileURLToPath(new URL("../",import.meta.url)),root=mkdtempSync(join(tmpdir(),"mdse-acceptance-")),seed=join(root,"seed"),remote=join(root,"remote.git"),sources=join(root,"sources");
mkdirSync(seed);mkdirSync(sources);
const git=(cwd,...args)=>execFileSync("git",["-C",cwd,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const put=(p,text)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,text,{flag:"wx"});};
const copy=(from,to)=>{mkdirSync(dirname(to),{recursive:true});copyFileSync(from,to,1);};
const noteDir=join(repo,"testing/fixtures/golden-charger");
for(const name of readdirSync(noteDir))if(name.endsWith(".md")&&name!=="README.md"&&statSync(join(noteDir,name)).isFile())copy(join(noteDir,name),join(seed,"10_Model",name));
put(join(seed,".vault.yaml"),"vault_uid: 20261207000000000aaaaaaaaaaaaa\nvault_name: Synthetic Acceptance\nauthor: fixtureoperator\nmdse_release: "+JSON.parse(readFileSync(join(repo,"package.json"),"utf8")).version+"\nschema: mdse-vault/0.1\n");
put(join(seed,".gitignore"),"/.mdse/\n/_ops/Transactions/\n/_ops/ImportReceipts/\n/.obsidian/\n/99_System/22_Views/\n");
const header="Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tAmount\tUnit";
const line=q=>"SAMPLE-TOP\tA\t01\tSAMPLE ASSEMBLY\t1\tSAMPLE-BRACKET\tA\t02\tSAMPLE BRACKET\t"+q+"\tea";
put(join(sources,"baseline.tsv"),header+"\n"+line(2)+"\n");put(join(sources,"update.tsv"),header+"\n"+line(3)+"\n");put(join(sources,"synthetic-evidence.txt"),"Synthetic evidence only.\n");
git(seed,"init","--initial-branch=main");git(seed,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","-c","commit.gpgsign=false","add",".");git(seed,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","-c","commit.gpgsign=false","commit","-m","Synthetic acceptance baseline");
git(seed,"switch","-c","shared-pilot");git(root,"clone","--bare",seed,remote);
git(remote,"symbolic-ref","HEAD","refs/heads/main");
const artifacts=[];
for(const name of ["operator-a","operator-b"]){
 const vault=join(root,name);git(root,"clone","--branch","shared-pilot",remote,vault);
 git(vault,"config","user.name",name);git(vault,"config","user.email",name+"@example.invalid");git(vault,"config","commit.gpgsign","false");
 put(join(vault,".mdse/workspace-coordination.json"),JSON.stringify({schema:1,mode:"managed"}));
 put(join(vault,".obsidian/community-plugins.json"),JSON.stringify(["mdse-workbench","mdse-testbench"]));
 for(const tool of ["workbench","testbench"]){
  const dist=join(repo,"tools",tool,"dist/plugin");
  for(const f of ["main.js","manifest.json","styles.css"]){const src=join(dist,f);copy(src,join(vault,".obsidian/plugins/mdse-"+tool,f));if(name==="operator-a")artifacts.push({tool,file:f,sha256:createHash("sha256").update(readFileSync(src)).digest("hex")});}
 }
}
// Verify both clone baselines, ignores and installed artifacts before reporting success.
const seedHead=git(seed,"rev-parse","HEAD");
for(const name of ["operator-a","operator-b"]){
 const vault=join(root,name);
 assert.equal(git(vault,"rev-parse","HEAD"),seedHead);
 assert.equal(git(vault,"symbolic-ref","--short","HEAD"),"shared-pilot");
 assert.equal(git(vault,"rev-parse","--symbolic-full-name","@{upstream}"),"refs/remotes/origin/shared-pilot");
 assert.equal(git(vault,"remote","get-url","origin"),remote);
 assert.equal(git(vault,"status","--porcelain","--untracked-files=all"),"");
 for(const p of [".mdse/workspace-coordination.json","_ops/Transactions/probe/prepared.json","_ops/ImportReceipts/probe.json",".obsidian/community-plugins.json"])assert.equal(git(vault,"check-ignore","--",p),p);
 for(const a of artifacts)assert.equal(createHash("sha256").update(readFileSync(join(vault,".obsidian/plugins/mdse-"+a.tool,a.file))).digest("hex"),a.sha256);
}
assert.equal(git(remote,"symbolic-ref","HEAD"),"refs/heads/main");
put(join(root,"fixture.json"),JSON.stringify({source:git(repo,"rev-parse","HEAD"),artifacts,vaults:["operator-a","operator-b"],remote:"remote.git",branch:"shared-pilot",scope:"synthetic disposable fixture only",checks:"clone identity, clean state, ignored evidence and installed artifact hashes verified"},null,2));
console.log("Disposable fixture created: "+root+"\nOpen operator-a and operator-b separately in Obsidian. Confirm settings manually: owner codes, origin/shared-pilot, publication roots/extensions. Never connect to a production remote. Use sources/baseline.tsv and sources/update.tsv.");
