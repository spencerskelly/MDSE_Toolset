/* Known synthetic paths only. No production filesystem support.
 * Guarded rename/unlink is not an atomic compare-and-swap; directory
 * persistence and noncooperating writer exclusion remain unqualified. */
import {lstatSync,fstatSync,readFileSync,writeFileSync,mkdirSync,readdirSync,realpathSync,openSync,closeSync,fsyncSync,renameSync,unlinkSync} from "node:fs";
import {join,dirname,basename} from "node:path";
import {tmpdir} from "node:os";
const names=["A.md","B.md","C.md"],marker="MDSE native journal fixture v1";
const stat=p=>lstatSync(p,{bigint:true});
const id=s=>[String(s.dev),String(s.ino)].join(":");
const safeDir=s=>s.isDirectory()&&!s.isSymbolicLink()&&s.ino!==0n;
const safeFile=s=>s.isFile()&&!s.isSymbolicLink()&&s.ino!==0n&&s.nlink===1n&&s.size<=1048576n;
const stamp=s=>JSON.stringify([id(s),String(s.size),String(s.mtimeNs),String(s.ctimeNs)]);
function rootFor(f){
 const root=realpathSync.native(f.root),s=stat(f.root);
 if(dirname(root)!==realpathSync.native(tmpdir())||!basename(root).startsWith("mdse-native-ledger-")||!safeDir(s))throw Error("Synthetic fixture required");
 const m=join(root,"fixture.marker");
 if(!safeFile(stat(m))||readFileSync(m,"utf8")!==marker)throw Error("Synthetic fixture marker required");
 return root;
}
export function provisionDisposableHost(f){
 const root=rootFor(f),parts=join(root,"Parts");
 mkdirSync(parts);
 writeFileSync(join(parts,"A.md"),"original",{flag:"wx"});
 writeFileSync(join(parts,"B.md"),"delete me",{flag:"wx"});
 return {...f,partsIdentity:id(stat(parts))};
}
export function openDisposableHost(f){
 const root=rootFor(f),parts=join(root,"Parts");
 function check(){
  const s=stat(parts);
  if(rootFor(f)!==root||!safeDir(s)||id(s)!==f.partsIdentity)throw Error("Synthetic target directory identity mismatch");
 }
 check();
 function pathFor(path){
  check();if(!names.some(n=>path==="Parts/"+n))throw Error("Only known synthetic targets allowed");
  const name=basename(path);
  if(readdirSync(parts).some(n=>n!==name&&n.normalize("NFKC").toLowerCase()===name.toLowerCase()))throw Error("Target alias");
  return join(parts,name);
 }
 function observe(p){
  let a;try{a=stat(p);}catch(e){if(e.code==="ENOENT")return null;throw e;}
  if(!safeFile(a))throw Error("Unsafe synthetic target");
  const fd=openSync(p,"r");
  try{
   const start=fstatSync(fd,{bigint:true});if(!safeFile(start)||stamp(start)!==stamp(a))throw Error("Target identity changed");
   const bytes=readFileSync(fd),end=fstatSync(fd,{bigint:true}),now=stat(p);
   if(!safeFile(end)||!safeFile(now)||stamp(start)!==stamp(end)||stamp(start)!==stamp(now)||BigInt(bytes.length)!==start.size)throw Error("Target changed during observation");
   return {bytes,stamp:stamp(end),id:id(end)};
  }finally{closeSync(fd);}
 }
 function read(path){return observe(pathFor(path))?.bytes??null;}
 function* entries(){
  check();const before=readdirSync(parts).sort();
  for(const name of before){
   if(!names.includes(name))throw Error("Unexpected or retained staged target: "+name);
   const bytes=read("Parts/"+name);if(bytes===null)throw Error("Target disappeared");
   yield ["Parts/"+name,bytes];
  }
  if(JSON.stringify(before)!==JSON.stringify(readdirSync(parts).sort()))throw Error("Directory changed during observation");check();
 }
 const equals=(a,b)=>a===null||b===null?a===b:Buffer.from(a).equals(b);
 function apply(t,interrupt){
  const p=pathFor(t.path),original=observe(p);
  if(!equals(original?.bytes??null,t.before))throw Error("Stale target before publication");
  if(t.after!==null&&t.after.length>1048576)throw Error("Synthetic image exceeds limit");
  if(t.before===null){
   const fd=openSync(p,"wx",0o600);
   try{writeFileSync(fd,t.after);fsyncSync(fd);interrupt("create-flushed");}finally{closeSync(fd);}
  }else if(t.after===null){
   if(observe(p)?.stamp!==original.stamp)throw Error("Stale delete");
   unlinkSync(p);interrupt("delete-applied");
  }else{
   const stage=join(parts,".mdse-"+basename(p)+".stage"),fd=openSync(stage,"wx",0o600);
   try{writeFileSync(fd,t.after);fsyncSync(fd);interrupt("stage-flushed");}finally{closeSync(fd);}
   const staged=observe(stage);
   if(!staged||!equals(staged.bytes,t.after))throw Error("Invalid staged content");
   check();
   if(observe(p)?.stamp!==original.stamp||observe(stage)?.stamp!==staged.stamp)throw Error("Staged target changed");
   renameSync(stage,p);interrupt("stage-published");
   if(observe(p)?.id!==staged.id)throw Error("Published identity changed");
  }
  if(!equals(read(t.path),t.after))throw Error("Target readback failed");
 }
 return {read,entries,apply};
}
