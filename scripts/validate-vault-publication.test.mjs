import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {validateVaultPublication} from "./validate-vault-publication.mjs";
import {NUMBER_POLICY_PATH,NUMBER_REGISTER_PATH,renderNumberPolicy,renderNumberRegister} from "../tools/workbench/src/numbering.ts";
const policy={schema:1,roots:["Parts","Changes"],extensions:[".md"]};
const note=(n,pn,rev="")=>["---","type: Object","subtype: part","id: OBJ-"+String(n).padStart(5,"0"),"uid: 202612180000000"+String(n).padStart(2,"0")+"aaaaaaaaaaaaa","status: Draft","tags: []","partNumber: "+pn,...(rev?["revision: "+rev]:[]),"---","# Synthetic part",""].join("\n");
function fixture(t){
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-publish-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",stdio:"pipe"}).trim();
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","core.autocrlf","false");
 const write=(p,s)=>{const f=path.join(root,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);};
 const commit=()=>{git("add","-A");git("-c","commit.gpgsign=false","commit","-m","Synthetic");return git("rev-parse","HEAD");};
 write("Parts/A.md",note(1,"P1"));write("Parts/A-A.md",note(2,"P1","A"));const base=commit();
 return {root,git,write,commit,base,check:head=>validateVaultPublication(root,base,head,policy)};
}
test("pinned vault checks allow distinct revision identities and stable UID move without using working copy",async t=>{
 const f=fixture(t);fs.renameSync(path.join(f.root,"Parts/A.md"),path.join(f.root,"Parts/A-moved.md"));
 f.write("Parts/A-B.md",note(3,"P1","B"));const head=f.commit();
 f.write("Parts/A-B.md","uncommitted broken data");
 const r=await f.check(head);assert.equal(r.status,"checks-pass",JSON.stringify(r.problems));assert.equal(r.headNotes,3);assert.equal(r.authorizesMerge,false);
});
test("duplicate UID, ID, part master and revision are held",async t=>{
 const f=fixture(t);f.write("Parts/duplicate.md",note(1,"P1"));f.write("Parts/duplicate-rev.md",note(3,"P1","A"));const r=await f.check(f.commit());
 for(const code of ["DUPLICATE_UID","DUPLICATE_ID","DUPLICATE_PART_MASTER","DUPLICATE_PART_REVISION"])assert(r.problems.some(p=>p.code===code),code);
});
test("UID removal and established revision changes held even if note is replaced",async t=>{
 const f=fixture(t);f.write("Parts/A.md",note(3,"P3"));f.write("Parts/A-A.md",note(2,"P1","B"));const r=await f.check(f.commit());
 assert(r.problems.some(p=>p.code==="GOVERNED_UID_REMOVED"));assert(r.problems.some(p=>p.code==="ESTABLISHED_IDENTITY_CHANGED"));
});
test("intermediate prohibited path held even when deleted before final head",async t=>{
 const f=fixture(t);f.write(".mdse/private.txt","synthetic");f.commit();fs.unlinkSync(path.join(f.root,".mdse/private.txt"));f.write("Parts/B.md",note(3,"P2"));const r=await f.check(f.commit());
 assert(r.problems.some(p=>p.code==="PUBLICATION_SCOPE"&&p.path===".mdse/private.txt"));
});
test("ambiguous frontmatter keys and partial identities do not silently pass",async t=>{
 const f=fixture(t);f.write("Parts/B.md",note(3,"P2").replace("partNumber: P2","partNumber: P2\n\"uid\": duplicate"));f.write("Parts/C.md","---\nuid: partial\n---\n");const r=await f.check(f.commit());
 assert(r.problems.some(p=>p.code==="AMBIGUOUS_IDENTITY_KEY"));assert(r.problems.some(p=>p.code==="PARTIAL_GOVERNED_IDENTITY"));
});
test("nonlinear and unsafe policy inputs refuse inspection",async t=>{
 const f=fixture(t);f.write("Parts/B.md",note(3,"P2"));const head=f.commit();
 await assert.rejects(validateVaultPublication(f.root,head,f.base,policy),/fast-forward/);
 await assert.rejects(validateVaultPublication(f.root,f.base,head,{...policy,roots:[".mdse"]}));
});

const ledgerPolicy={...policy,roots:[...policy.roots,"_ops/Numbering"]};
const entry=(number,path,status="issued")=>({kind:"part",number,path,at:"2026-12-18T12:00:00.000Z",by:"engineera----",status,...(status==="voided"?{reason:"synthetic cancelled allocation"}:{})});
function numberedFixture(t){
 const f=fixture(t);f.write(NUMBER_POLICY_PATH,renderNumberPolicy({partStart:"50000",partEnd:"59999",status:"approved"}));
 f.write("Parts/N.md",note(3,"50000"));const a=entry("50000","Parts/N.md");
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([a]));const base=f.commit();
 return {...f,a,base,check:head=>validateVaultPublication(f.root,base,head,ledgerPolicy)};
}
test("controlled allocation on approved range requires matching appended history; legacy import and revisions remain distinct",async t=>{
 const f=numberedFixture(t);
 f.write("Parts/Next.md",note(4,"50001"));f.write("Parts/Next-A.md",note(5,"50001","A"));
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([f.a,entry("50001","Parts/Next.md")]));
 const r=await f.check(f.commit());assert.equal(r.status,"checks-pass",JSON.stringify(r.problems));assert.equal(r.legacyUnregisteredNumbers,1);
});
test("missing register, issued orphan and out-of-range allocation hold",async t=>{
 const f=numberedFixture(t);
 f.write("Parts/Next.md",note(4,"50001"));
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([f.a,entry("60000","Parts/Missing.md")]));
 const r=await f.check(f.commit());
 for(const code of ["NEW_CONTROLLED_NUMBER_UNREGISTERED","NUMBER_OUTSIDE_APPROVED_RANGE","ISSUED_NUMBER_HAS_NO_MASTER"])assert(r.problems.some(p=>p.code===code),code);
});
test("intermediate ledger rewrite or deletion cannot be hidden by restoring final bytes",async t=>{
 const f=numberedFixture(t);
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([{...f.a,by:"engineerb----"}]));f.commit();
 fs.unlinkSync(path.join(f.root,NUMBER_REGISTER_PATH));f.commit();
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([f.a]));f.write("Parts/New.md",note(4,"P2"));
 const r=await f.check(f.commit());
 assert(r.problems.some(p=>p.code==="NUMBER_HISTORY_REWRITTEN"));assert(r.problems.some(p=>p.code==="NUMBER_REGISTER_REMOVED"));
});
test("voided allocation cannot be reused by a later master; candidate policy changes hold",async t=>{
 const f=numberedFixture(t);
 const voided=entry("50001","Parts/Unused.md","voided");
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([f.a,voided]));f.commit();
 f.write("Parts/Next.md",note(4,"50001"));f.write(NUMBER_REGISTER_PATH,renderNumberRegister([f.a,{...voided,status:"issued"}]));
 f.write(NUMBER_POLICY_PATH,renderNumberPolicy({partStart:"50000",partEnd:"69999",status:"approved"}));
 const r=await f.check(f.commit());
 assert(r.problems.some(p=>p.code==="NUMBER_HISTORY_REWRITTEN"));assert(r.problems.some(p=>p.code==="NUMBER_POLICY_CHANGE_REQUIRES_ADMIN_BASELINE"));
});
