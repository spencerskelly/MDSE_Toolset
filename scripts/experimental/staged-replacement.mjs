/* Synthetic-only staged replacement experiment. Same-directory rename is
 * an atomic namespace operation on supported local filesystems, NOT an
 * atomic compare-and-swap or a guarantee of power-loss persistence.
 * Never fall back to truncating or deleting the destination. */
import {lstatSync,fstatSync,openSync,closeSync,writeFileSync,readFileSync,fsyncSync,renameSync,writeSync} from "node:fs";
import {dirname,join} from "node:path";
function stat(p){return lstatSync(p,{bigint:true});}
function same(a,b){return a.ino!==0n&&a.ino===b.ino&&a.dev===b.dev;}
function unchanged(a,b){return same(a,b)&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;}
function safe(s){if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1n||s.size>1048576n)throw Error("Unsafe staged replacement file");}
function readVerified(p,expected){
 const a=stat(p);safe(a);const fd=openSync(p,"r");
 try{
  const before=fstatSync(fd,{bigint:true});safe(before);
  if(!unchanged(a,before))throw Error("File identity changed");
  const bytes=readFileSync(fd),after=fstatSync(fd,{bigint:true});
  if(!unchanged(before,after)||!unchanged(after,stat(p))||!bytes.equals(expected))throw Error("File content or identity changed");
  return after;
 }finally{closeSync(fd);}
}
export const stageName=".mdse-operation-1-modify.stage";
export function replaceSyntheticFile(p,before,after,interrupt){
 if(!p.endsWith("/modify.md")&&!p.endsWith("\\modify.md"))throw Error("Synthetic replacement only");
 if(!Buffer.isBuffer(before)||!Buffer.isBuffer(after)||after.length<4||after.length>1048576)throw Error("Invalid synthetic images");
 const dir=dirname(p),root=stat(dir);
 if(!root.isDirectory()||root.isSymbolicLink())throw Error("Unsafe destination directory");
 const original=readVerified(p,before),stage=join(dir,stageName);
 // Exclusive creation: existing stage evidence must never be overwritten.
 const fd=openSync(stage,"wx",0o600);
 try{
  if(writeSync(fd,after,0,4,0)!==4)throw Error("Short stage write");
  fsyncSync(fd);interrupt("during-stage");
  const remaining=after.length-4;
  if(writeSync(fd,after,4,remaining,4)!==remaining)throw Error("Short stage write");
  fsyncSync(fd);
 }finally{closeSync(fd);}
 const staged=readVerified(stage,after);
 interrupt("before-rename");
 // Revalidate the stage, source and directory as late as possible. A
 // noncooperating writer can still race the final checks and rename.
 const current=readVerified(p,before);
 if(!unchanged(original,current)||!unchanged(staged,readVerified(stage,after))||!same(root,stat(dir)))throw Error("Replacement identity changed");
 renameSync(stage,p);
 interrupt("after-rename");
 const published=readVerified(p,after);
 if(!same(staged,published))throw Error("Published identity changed");
}
