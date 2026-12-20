// Private local POSIX evaluation archive. No release authority, credentials,
// remote operations or vault writes. Requires an independently provisioned,
// exclusive, trusted local directory. Not a WORM or Windows implementation.
import fs from "node:fs";
import path from "node:path";
import {readPreMergeEvidence} from "./release-evidence.mjs";
import {readPreMergeConcurrency,capturePreMergeConcurrency} from "./release-concurrency-evidence.mjs";
import {readPostMergeEvidence} from "./release-post-merge.mjs";
import {prepareReleaseDisposition,readReleaseDisposition} from "./release-disposition.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const maxBytes=256*1024;
const exists=p=>{try{return fs.lstatSync(p);}catch(e){if(e.code==="ENOENT")return null;throw e;}};
const sameFile=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
const inside=(a,b)=>{const r=path.relative(b,a);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
const flags=fs.constants;
function privateDir(s){
 return s?.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o7777)===0o700;
}
function privateFile(s,pending){
 return s?.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&
  ((s.mode&0o7777)===0o400||pending&&(s.mode&0o7777)===0o600)&&
  (s.nlink===1||s.nlink===2)&&s.size<=maxBytes;
}
/** Root must already exist, with mode 0700, outside the independently selected
 * repository, on a qualified local filesystem. No network FS or shared-writer
 * guarantees are implied. The host must protect its ancestors and trust all
 * processes with the same OS identity. No candidate-controlled path is used. */
export function openReleaseArchive({root,repository}){
 ensure(["linux","darwin"].includes(process.platform)&&typeof process.getuid==="function"&&typeof flags.O_NOFOLLOW==="number"&&typeof flags.O_DIRECTORY==="number","Local POSIX archive candidate unavailable on this platform");
 ensure(typeof root==="string"&&path.isAbsolute(root)&&typeof repository==="string"&&path.isAbsolute(repository),"Explicit absolute private root and trusted repository required");
 const dir=fs.realpathSync(root),repo=fs.realpathSync(repository);
 ensure(dir===path.resolve(root)&&!inside(dir,repo)&&!inside(repo,dir),"Archive must be a separate canonical directory");
 // Refuse an archive inside a detected Git worktree, even an unrelated one.
 for(let p=dir;;p=path.dirname(p)){ensure(!exists(path.join(p,".git"))&&!p.split(path.sep).includes(".git"),"Archive inside Git checkout refused");if(path.dirname(p)===p)break;}
 const initial=fs.lstatSync(dir);
 ensure(privateDir(initial),"Archive root must be owned by the current user with mode 0700");
 function assertRoot(){
  const s=fs.lstatSync(dir);
  ensure(fs.realpathSync(dir)===dir&&privateDir(s)&&sameFile(s,initial),"Private archive root changed");
 }
 function syncDir(){
  assertRoot();const fd=fs.openSync(dir,flags.O_RDONLY|flags.O_DIRECTORY|flags.O_NOFOLLOW);
  try{ensure(sameFile(fs.fstatSync(fd),initial),"Archive directory identity changed");fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 }
 function paths(kind,sha256){
  ensure(["pre","post","disposition","concurrency"].includes(kind)&&digest(sha256),"Invalid archive record reference");
  const name=kind+"-"+sha256+".json";
  return {final:path.join(dir,name),pending:path.join(dir,".pending-"+name)};
 }
 function readFile(p,pending=false){
  assertRoot();const before=exists(p);
  ensure(privateFile(before,pending),"Missing, nonregular, unsafe or oversized evidence file");
  const fd=fs.openSync(p,flags.O_RDONLY|flags.O_NOFOLLOW|flags.O_NONBLOCK);
  try{
   const s=fs.fstatSync(fd);
   ensure(privateFile(s,pending)&&sameFile(before,s),"Evidence file identity changed");
   const bytes=Buffer.alloc(s.size+1);let n=0;
   while(n<bytes.length){const count=fs.readSync(fd,bytes,n,bytes.length-n,null);if(!count)break;n+=count;}
   const after=fs.fstatSync(fd),named=exists(p);
   ensure(n===s.size&&privateFile(after,pending)&&named&&sameFile(s,after)&&sameFile(s,named)&&after.size===s.size&&after.mtimeMs===s.mtimeMs&&after.ctimeMs===s.ctimeMs,"Evidence file changed during read");
   return {text:new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,n)),stat:after};
  }finally{fs.closeSync(fd);}
 }
 function dispositionInput({expected,preDigest,postDigest,scope,policy}){
  ensure(digest(preDigest)&&digest(postDigest),"Disposition requires independent pre- and post-merge references");
  const pre=read({kind:"pre",sha256:preDigest,expected});
  const post=read({kind:"post",sha256:postDigest,expected,preDigest});
  return {expected,preText:pre.text,preDigest,postText:post.text,postDigest,scope,policy,repo};
 }
 function verifier(ref){
  const {kind,sha256,expected,preDigest,postDigest,scope,policy}=ref;
  paths(kind,sha256);
  if(kind==="pre"){
   ensure([preDigest,postDigest,scope,policy].every(x=>x===undefined),"Unexpected pre-merge reference");
   return text=>readPreMergeEvidence(text,sha256,expected);
  }
  if(kind==="concurrency"){
   ensure([postDigest,scope,policy].every(x=>x===undefined)&&digest(preDigest),"Concurrency requires independently retained pre-merge digest");
   const pre=read({kind:"pre",sha256:preDigest,expected});
   return text=>readPreMergeConcurrency(text,sha256,{expected,preText:pre.text,preDigest,repo});
  }
  if(kind==="disposition"){
   const input=dispositionInput(ref);
   return text=>readReleaseDisposition(text,sha256,input);
  }
  ensure([postDigest,scope,policy].every(x=>x===undefined)&&digest(preDigest),"Post-merge evidence requires independently retained pre-merge digest");
  const pre=read({kind:"pre",sha256:preDigest,expected});
  return text=>readPostMergeEvidence(text,sha256,expected,pre.text,preDigest);
 }
 // Reconcile trusted Git objects again before creating or recovering a
 // disposition. A canonical digest by itself is never proof of actual scope.
 function verifyDispositionForWrite(ref,text){
  if(ref.kind!=="disposition")return;
  const input=dispositionInput(ref),body=readReleaseDisposition(text,ref.sha256,input);
  const checked=prepareReleaseDisposition({...input,preparedAt:body.preparedAt});
  ensure(checked.sha256===ref.sha256&&checked.text===text,"Disposition differs from inspected released scope");
 }
 function prepareDisposition(ref){
  assertRoot();
  ensure(ref?.kind===undefined&&ref?.sha256===undefined,"Preparation cannot accept a candidate disposition reference");
  return prepareReleaseDisposition({...dispositionInput(ref),preparedAt:ref.preparedAt});
 }
 async function captureConcurrency({expected,preDigest,config,api,clock}){
  assertRoot();
  const pre=read({kind:"pre",sha256:preDigest,expected});
  const evidence=await capturePreMergeConcurrency({expected,preDigest,preText:pre.text,repo,config,api},{clock});
  const retained=retain({kind:"concurrency",sha256:evidence.sha256,expected,preDigest},evidence.text);
  return {...retained,text:evidence.text};
 }
 function read(ref){
  const p=paths(ref.kind,ref.sha256),verify=verifier(ref);
  assertRoot();ensure(!exists(p.pending),"Unresolved evidence write; inspect and recover first");
  const r=readFile(p.final);
  ensure(r.stat.nlink===1,"Unexpected evidence file links");
  return {text:r.text,body:verify(r.text)};
 }
 function inspect(ref){
  const p=paths(ref.kind,ref.sha256),verify=verifier(ref);
  assertRoot();
  const f=exists(p.final),s=exists(p.pending);
  if(!f&&!s)return {state:"absent"};
  try{
   if(f&&s){
    const a=readFile(p.final),b=readFile(p.pending,true);
    ensure(sameFile(a.stat,b.stat)&&a.stat.nlink===2&&b.stat.nlink===2&&a.text===b.text,"Unexpected linked evidence state");
    verify(a.text);return {state:"linked-pending"};
   }
   if(f){const a=readFile(p.final);ensure(a.stat.nlink===1,"Unexpected evidence file links");verify(a.text);return {state:"retained"};}
   const b=readFile(p.pending,true);ensure(b.stat.nlink===1,"Unexpected pending evidence links");verify(b.text);return {state:"pending-valid"};
  }catch{return {state:"held",reason:"Unsafe, incomplete or inconsistent evidence bytes; preserve for private administrative review"};}
 }
 function sealPending(p,verify){
  const b=readFile(p,true);verify(b.text);
  const fd=fs.openSync(p,flags.O_RDONLY|flags.O_NOFOLLOW|flags.O_NONBLOCK);
  try{
   const s=fs.fstatSync(fd);
   ensure(privateFile(s,true)&&sameFile(s,b.stat)&&s.nlink===1&&s.size===b.stat.size&&s.mtimeMs===b.stat.mtimeMs&&s.ctimeMs===b.stat.ctimeMs,"Pending evidence changed before sealing");
   fs.fchmodSync(fd,0o400);fs.fsyncSync(fd);
  }finally{fs.closeSync(fd);}
  syncDir();
 }
 function finish(ref){
  const p=paths(ref.kind,ref.sha256),verify=verifier(ref);
  const state=inspect(ref).state;
  if(state==="retained"){syncDir();return {state:"already-retained",sha256:ref.sha256};}
  ensure(state==="pending-valid"||state==="linked-pending","Evidence cannot be recovered automatically");
  verifyDispositionForWrite(ref,readFile(state==="pending-valid"?p.pending:p.final,state==="pending-valid").text);
  if(state==="pending-valid"){
   sealPending(p.pending,verify);
   // Atomic create-only destination on the same filesystem. EEXIST is a hold,
   // never a reason to remove or overwrite the destination.
   assertRoot();fs.linkSync(p.pending,p.final);
  }
  ensure(inspect(ref).state==="linked-pending","Published evidence identity or bytes could not be verified");
  syncDir(); // final name is durable before removing the staging name
  assertRoot();ensure(inspect(ref).state==="linked-pending","Staging changed before cleanup");fs.unlinkSync(p.pending);syncDir();
  read(ref);
  return {state:"retained",sha256:ref.sha256};
 }
 function retain(ref,text){
  const p=paths(ref.kind,ref.sha256),verify=verifier(ref);
  ensure(typeof text==="string"&&Buffer.byteLength(text)<=maxBytes,"Invalid archive evidence bytes");verify(text);
  verifyDispositionForWrite(ref,text);
  const state=inspect(ref).state;
  if(state==="retained"){
   ensure(read(ref).text===text,"Retained bytes differ");syncDir();return {state:"already-retained",sha256:ref.sha256};
  }
  ensure(state==="absent","Existing or interrupted record held; inspect and recover explicitly");
  assertRoot();
  const fd=fs.openSync(p.pending,flags.O_WRONLY|flags.O_CREAT|flags.O_EXCL|flags.O_NOFOLLOW,0o600);
  try{fs.writeFileSync(fd,text,{encoding:"utf8"});fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  syncDir();
  return finish(ref);
 }
 // Test directory durability capability before accepting any operation.
 syncDir();
 return Object.freeze({retain,read,inspect,recover:finish,prepareDisposition,captureConcurrency});
}
