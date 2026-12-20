/* Synthetic-only filesystem transaction host. NOT a production adapter.
 * No rollback/replay, no external vaults, no claim of power-loss durability.
 * Journal grant excludes cooperative writers only; arbitrary external edits
 * can race filesystem operations. In-place replacement intentionally permits
 * crash tests of torn writes, not a recommendation for production writes. */
import {realpathSync,lstatSync,readFileSync,writeFileSync,openSync,closeSync,fsyncSync,fstatSync,ftruncateSync,unlinkSync,mkdirSync,readdirSync,writeSync} from "node:fs";
import {join,dirname,basename} from "node:path";
import {tmpdir} from "node:os";
import {openSyntheticJournal,provisionSyntheticJournal} from "./native-journal.mjs";
import {replaceSyntheticFile,stageName} from "./staged-replacement.mjs";
const marker="MDSE native journal fixture v1",vaultId="synthetic-vault";
const paths=["create.md","modify.md","delete.md"];
const b=s=>Buffer.from(s,"utf8");
export const fixturePlan=()=>({id:"operation-1",actor:"synthetic-user",context:"Synthetic create, modify, delete",targets:[
 {path:paths[0],before:null,after:b("new file\n")},
 {path:paths[1],before:b("original content\n"),after:b("replacement content\n")},
 {path:paths[2],before:b("retain original until deletion\n"),after:null}
]});
function fixtureDir(root){
 const real=realpathSync.native(root),temp=realpathSync.native(tmpdir());
 if(dirname(real)!==temp||!basename(real).startsWith("mdse-native-ledger-")||lstatSync(root).isSymbolicLink())throw Error("Synthetic fixture required");
 const m=join(real,"fixture.marker"),st=lstatSync(m);
 if(!st.isFile()||st.isSymbolicLink()||readFileSync(m,"utf8")!==marker)throw Error("Synthetic marker required");
 const dir=join(real,"targets"),s=lstatSync(dir);
 if(!s.isDirectory()||s.isSymbolicLink())throw Error("Unsafe synthetic target folder");
 return dir;
}
export function provisionFilesystemFixture(){
 const root=provisionSyntheticJournal(vaultId);
 mkdirSync(join(root,"targets"),{mode:0o700});
 for(const t of fixturePlan().targets)if(t.before!==null)writeFileSync(join(root,"targets",t.path),t.before,{flag:"wx"});
 return root;
}
function checkedPath(root,path){
 if(!paths.includes(path))throw Error("Only known synthetic targets allowed");
 const dir=fixtureDir(root);
 if(readdirSync(dir).some(n=>n!==path&&n.normalize("NFKC").toLowerCase()===path.toLowerCase()))throw Error("Path alias");
 return join(dir,path);
}
function statOrAbsent(p){
 try{return lstatSync(p);}catch(e){if(e.code==="ENOENT")return null;throw e;}
}
function safeStat(s){
 if(!s||!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>1024*1024)throw Error("Unsafe or oversized target");
}
function sameIdentity(a,b){return a.ino!==0&&a.ino===b.ino&&a.dev===b.dev;}
function equal(a,b){return a===null||b===null?a===b:a.equals(b);}
export function readFixtureTarget(root,path){
 const p=checkedPath(root,path),s=statOrAbsent(p);
 if(s===null)return null;
 safeStat(s);const fd=openSync(p,"r");
 try{
  const a=fstatSync(fd);safeStat(a);if(!sameIdentity(s,a))throw Error("Target identity changed");
  const data=readFileSync(fd),z=fstatSync(fd),now=statOrAbsent(p);
  if(!now||!sameIdentity(a,now)||!sameIdentity(a,z)||a.size!==z.size||a.mtimeMs!==z.mtimeMs||a.ctimeMs!==z.ctimeMs||data.length!==z.size)throw Error("Target changed during observation");
  return data;
 }finally{closeSync(fd);}
}
function apply(root,t,interrupt,strategy){
 const p=checkedPath(root,t.path);
 if(!equal(readFixtureTarget(root,t.path),t.before))throw Error("Stale target before mutation: "+t.path);
 if(t.before===null){
  const fd=openSync(p,"wx",0o600);try{writeFileSync(fd,t.after);fsyncSync(fd);}finally{closeSync(fd);}
 }else if(t.after===null){
  // Guarded unlink is not a cross-process atomic compare-and-delete.
  if(!equal(readFixtureTarget(root,t.path),t.before))throw Error("Stale delete");
  unlinkSync(p);
 }else if(strategy==="staged"){
  replaceSyntheticFile(p,t.before,t.after,interrupt);
 }else{
  const s=lstatSync(p);safeStat(s);const fd=openSync(p,"r+");
  try{
   const a=fstatSync(fd);safeStat(a);
   if(!sameIdentity(s,a)||!equal(readFileSync(fd),t.before))throw Error("Stale replacement");
   // Deliberately interruptible in-place write for synthetic torn-write testing.
   ftruncateSync(fd,0);
   writeSync(fd,t.after.subarray(0,4),0,4,0);
   fsyncSync(fd);interrupt("during-modify");
   writeSync(fd,t.after,4,t.after.length-4,4);
   fsyncSync(fd);
  }finally{closeSync(fd);}
 }
 if(!equal(readFixtureTarget(root,t.path),t.after))throw Error("Target readback failed: "+t.path);
}
export function openFilesystemFixture(root,{strategy="torn-test"}={}){
 if(!["staged","torn-test"].includes(strategy))throw Error("Unknown synthetic strategy");
 fixtureDir(root);
 const journal=openSyntheticJournal(root,vaultId),read=async p=>readFixtureTarget(root,p);
 return {journal,read,async inspect(){
  const result=await journal.inspect(read);
  const stage=statOrAbsent(join(fixtureDir(root),stageName));
  if(stage)return {...result,state:"blocked",issues:[...result.issues,"Retained replacement stage; preserve for review"]};
  return result;
 },
  async execute(interrupt=()=>{}){
   if(statOrAbsent(join(fixtureDir(root),stageName)))throw Error("Retained replacement stage; preserve for review");
   const plan=fixturePlan();
   interrupt("before-prepare");
   const grant=await journal.prepare(plan,read);
   interrupt("after-prepare");
   for(const t of plan.targets){apply(root,t,interrupt,strategy);interrupt("after-"+t.path.split(".")[0]);}
   interrupt("before-receipt");
   const receipt=await journal.finish(grant,read);
   interrupt("after-receipt");
   return receipt;
  },
  close:()=>journal.close()};
}
