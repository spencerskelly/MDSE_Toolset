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

// Core validation requires the standard leading properties through tags.
const withLifecycle=(text,state)=>text.replace("tags: []","tags: []\npartLifecycle: "+state);
test("explicit availability may progress from proposed to current without changing identity",async t=>{
 const f=fixture(t);f.write("Parts/B.md",withLifecycle(note(3,"P2"),"proposed"));f.commit();
 f.write("Parts/B.md",withLifecycle(note(3,"P2"),"current"));const r=await f.check(f.commit());
 assert.equal(r.status,"checks-pass",JSON.stringify(r.problems));assert.equal(r.authorizesMerge,false);
});
test("retired or obsolete reactivation in intermediate commits is held even after restoration",async t=>{
 const f=fixture(t);f.write("Parts/A.md",note(1,"P1").replace("status: Draft","status: Retired"));f.write("Parts/A-A.md",withLifecycle(note(2,"P1","A"),"obsolete"));f.commit();
 f.write("Parts/A.md",note(1,"P1"));f.write("Parts/A-A.md",withLifecycle(note(2,"P1","A"),"current"));const bypass=f.commit();
 f.write("Parts/A.md",note(1,"P1").replace("status: Draft","status: Retired"));f.write("Parts/A-A.md",withLifecycle(note(2,"P1","A"),"obsolete"));const r=await f.check(f.commit());
 for(const code of ["RETIRED_NOTE_REACTIVATION_REQUIRES_REVIEW","OBSOLETE_PART_REACTIVATION_REQUIRES_REVIEW"])assert(r.problems.some(p=>p.code===code&&p.commit===bypass),code);
});
test("explicit part lifecycle removal and invalid or ambiguous values are held",async t=>{
 const f=fixture(t);f.write("Parts/A.md",withLifecycle(note(1,"P1"),"proposed"));f.commit();
 f.write("Parts/A.md",note(1,"P1"));f.write("Parts/B.md",withLifecycle(note(3,"P2"),"released"));
 f.write("Parts/C.md",withLifecycle(note(4,"P3"),"current").replace("partLifecycle: current","partLifecycle: current\npartLifecycle: obsolete"));
 const r=await f.check(f.commit());
 for(const code of ["PART_LIFECYCLE_REMOVED","INVALID_PART_LIFECYCLE","AMBIGUOUS_IDENTITY_KEY"])assert(r.problems.some(p=>p.code===code),code);
});
test("a UID removed and reintroduced later is held; a same-commit move is permitted",async t=>{
 const f=fixture(t);fs.unlinkSync(path.join(f.root,"Parts/A.md"));const removed=f.commit();f.write("Parts/A-restored.md",note(1,"P1"));
 const r=await f.check(f.commit());assert(r.problems.some(p=>p.code==="GOVERNED_UID_REMOVED_IN_COMMIT"&&p.commit===removed));
});
test("private import receipts remain excluded even with an explicitly allowed operations root and JSON extension",async t=>{
 const f=fixture(t);f.write("_ops/ImportReceipts/IMP-261218-120000-synthetic.json","{}");const head=f.commit();
 const r=await validateVaultPublication(f.root,f.base,head,{...policy,roots:[...policy.roots,"_ops"],extensions:[".md",".json"]});
 assert(r.problems.some(p=>p.code==="PUBLICATION_SCOPE"&&p.path.startsWith("_ops/ImportReceipts/")&&p.detail.includes("Local-only")));
});

test("out-of-order lifecycle field remains held by the existing note validator",async t=>{
 const f=fixture(t);f.write("Parts/B.md",note(3,"P2").replace("status: Draft","status: Draft\npartLifecycle: current"));
 const r=await f.check(f.commit());assert(r.problems.some(p=>p.code==="NOTE_PROPERTY_ORDER"&&p.path==="Parts/B.md"));
});
test("obsolete part can be moved with its UID and explicit availability intact",async t=>{
 const f=fixture(t);f.write("Parts/A.md",withLifecycle(note(1,"P1"),"obsolete"));f.commit();
 fs.renameSync(path.join(f.root,"Parts/A.md"),path.join(f.root,"Parts/A-moved.md"));
 const r=await f.check(f.commit());assert.equal(r.status,"checks-pass",JSON.stringify(r.problems));
});
test("reserved AI proposal paths are held even under explicitly allowed engineering folders",async t=>{
 const f=fixture(t);f.write("Parts/MDSE-AI-Operations/proposal.md","unapproved AI result");
 f.write("Parts/_mdse_ai/work.md","unapproved material");
 const r=await f.check(f.commit());
 assert(r.problems.some(p=>p.code==="PUBLICATION_SCOPE"&&p.path==="Parts/MDSE-AI-Operations/proposal.md"));
 assert(r.problems.some(p=>p.code==="PUBLICATION_SCOPE"&&p.path==="Parts/_mdse_ai/work.md"));
});

test("publication rejects claiming or removing a formerly allocated number across branches",async t=>{
 const f=fixture(t);
 const history=note(1,"P1")+"\n## Former ids\n\n- OBJ-00012 (uid 20261218000000012aaaaaaaaaaaaa)\n";
 f.write("Parts/A.md",history);const old=f.commit();
 f.write("Parts/New.md",note(12,"P12"));f.write("Parts/A.md",note(1,"P1"));const head=f.commit();
 const r=await validateVaultPublication(f.root,old,head,policy);
 for(const code of ["FORMER_MODEL_ID_REUSED","FORMER_MODEL_UID_REUSED","FORMER_MODEL_ID_RESERVATION_REMOVED","FORMER_MODEL_UID_RESERVATION_REMOVED"])assert(r.problems.some(p=>p.code===code),code);
});

test("independent clones choosing the same next ID cannot publish to the combined latest base",async t=>{
 const f=fixture(t);
 f.git("checkout","-b","other",f.base);
 f.write("Parts/Other.md",note(4,"OTHER").replace("id: OBJ-00004","id: OBJ-00003"));const other=f.commit();
 f.git("checkout","main");f.write("Parts/Main.md",note(3,"MAIN"));const latest=f.commit();
 f.git("cherry-pick",other);const combined=f.git("rev-parse","HEAD");
 const result=await validateVaultPublication(f.root,latest,combined,policy);
 assert.equal(result.status,"held");assert(result.problems.some(p=>p.code==="DUPLICATE_ID"));
 assert(!result.problems.some(p=>p.code==="DUPLICATE_UID"));
});

test("new explicitly assigned PN cannot skip the next consecutive number even when in approved range",async t=>{
 const f=numberedFixture(t);
 f.write("Parts/Next.md",note(4,"50002").replace("partNumber: 50002","partNumber: 50002\nnumberingStatus: Assigned"));
 f.write(NUMBER_REGISTER_PATH,renderNumberRegister([f.a,entry("50002","Parts/Next.md")]));
 const r=await f.check(f.commit());assert(r.problems.some(p=>p.code==="PART_NUMBER_NOT_CONSECUTIVE"));
});

import * as Flows from "../tools/workbench/src/flows.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {procedureLineageStatus,planProcedureRecovery} from "../tools/workbench/src/native_lineage.ts";
function procedureFixture(t){
 const f=fixture(t),p="Parts/Procedure.md",author="aaaaaaaaaaaaa",uid="20261218000000009aaaaaaaaaaaaa",history="_ops/DefinitionHistory/"+uid+"/v0001.md",def=Flows.flowDef("VCS");
 f.write(p,"---\ntype: Procedure\nsubtype: test\nid: PROC-00009\nuid: "+uid+"\nstatus: Draft\ntags: []\n---\n# Synthetic procedure\n\nHuman text.\n");const base=f.commit();
 const files=new Map([[p,fs.readFileSync(path.join(f.root,p),"utf8")]]);
 let r=Flows.startFlow(def,buildIndex(files),p,author,new Date("2026-12-26T08:00:00Z"),[]);Flows.captureDefinitionContext(r,files);
 Object.assign(r.vals,{"rs.type":"Other","rs.stmt":"Synthetic","vcs.kind":"Procedure","vcs.intent":"Revise existing definition","vcs.name":"Synthetic procedure","vcs.applicability":"Synthetic","vcs.source":"Observe","vcs.entry":"Before","vcs.exit":"After","vcs.safety":"Hold","vcs.owner":"Reviewer","vcs.gaps":"None known","vcs.next":"Review native draft definition"});
 r.vals["vcs.name"]=buildIndex(files).notes.get(p).title;
 r.rows.vcsSteps=[{stepId:"step-0001",state:"Active",action:"Observe",expected:"Observed",dependency:"",evidence:"Note"}];
 for(const key of ["driving-reason","define-scope","define-reusable-content","record-review-handoff"]){const out=Flows.submitSection(def,r,key,author,new Date("2026-12-26T08:01:00Z"));assert(out.rec,out.error);r=out.rec;}
 const save=Flows.planSaveFlow(def,r,files);assert.deepEqual(save.problems,[]);files.set(save.writes[0].path,save.writes[0].after);
 const v=Flows.nativeDraftPreview(r,files);assert(!v.error,v.error);
 const put=()=>{for(const [a,b] of [[save.writes[0].path,save.writes[0].after],[v.history.path,v.history.after],[p,v.after]])f.write(a,b);};
 return {...f,p,base,history,v,put,flow:save.writes[0].path,checkFrom:(from,head)=>validateVaultPublication(f.root,from,head,{...policy,roots:[...policy.roots,"_ops/DefinitionHistory","_ops/Flows"]})};
}
test("publication accepts a new Procedure version and holds later history edits, removal and unrecorded section changes",async t=>{
 const f=procedureFixture(t);f.put();const applied=f.commit(),ok=await f.checkFrom(f.base,applied);assert.equal(ok.status,"checks-pass",JSON.stringify(ok.problems));
 const codes=async()=>{const r=await f.checkFrom(applied,f.commit());return new Set(r.problems.map(p=>p.code));},reset=()=>{f.git("reset","--hard",applied);};
 f.write(f.history,f.v.history.after.replace("Observed","Rewritten"));let c=await codes();assert(c.has("DEFINITION_HISTORY_CHANGED")&&c.has("DEFINITION_HISTORY_HELD"));reset();
 // Changed in one commit and put back in the next is still an edit of retained evidence.
 f.write(f.history,"temporary");f.commit();f.write(f.history,f.v.history.after);c=await codes();assert(c.has("DEFINITION_HISTORY_CHANGED")&&!c.has("DEFINITION_HISTORY_HELD"));reset();
 fs.unlinkSync(path.join(f.root,f.history));c=await codes();assert(c.has("DEFINITION_HISTORY_CHANGED"));reset();
 f.write(f.p,f.v.after.replace('"Observe"','"Hand edit"'));c=await codes();assert(c.has("DEFINITION_HISTORY_HELD"));
 // The same outside edit publishes once a reviewed adoption record accompanies it.
 const live=new Map([f.p,f.history,f.flow].map(p=>[p,fs.readFileSync(path.join(f.root,p),"utf8")])),lineage=procedureLineageStatus(live,f.p).lineage;
 const adopted=planProcedureRecovery(live,"bbbbbbbbbbbbb",{path:f.p,action:"adopt-edit",headHash:lineage.head.hash,at:"2026-12-26T09:00:00Z",reason:"Synthetic typo"});assert.deepEqual(adopted.problems,[]);
 f.write(adopted.writes[0].path,adopted.writes[0].after);assert.deepEqual([...await codes()],[]);reset();
 f.write(f.p,f.v.after.replace("Human text.","Human text. More."));assert.deepEqual([...await codes()],[]);
});
