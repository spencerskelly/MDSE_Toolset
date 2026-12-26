import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../src/numbering.ts";

const part = (pn:string, rev="") => "---\ntype: Object\nsubtype: part\npartNumber: \""+pn+"\"\n"+
  (rev ? "revision: "+rev+"\n" : "")+"---\n# Part\n";
const eco = (num:string) => "---\ntype: Info\nsubtype: change\necoNumber: \""+num+"\"\n---\n# ECO\n";
const approved = (start:string,end:string) => N.renderNumberPolicy({partStart:start,partEnd:end,status:"approved"});

test("part number range is configurable and draft blocks issue",()=>{
  const files=new Map<string,string>();
  assert.equal(N.parseNumberPolicy(undefined).status,"draft");
  assert.equal(N.nextPartNumberFromFiles(files),"42000000","legacy candidate is not approved");
  assert.throws(()=>N.withNumberRegister(files,[{path:"Parts/42000000.md",before:null,after:part("42000000")}],"ENG",new Date()),/DRAFT/);
  files.set(N.NUMBER_POLICY_PATH,approved("50000","59999"));
  assert.equal(N.nextPartNumberFromFiles(files),"50000");
  files.set("Old/50004.md",part("50004"));
  assert.equal(N.nextPartNumberFromFiles(files),"50005","never fill holes below highest issued value");
  assert.throws(()=>N.parseNumberPolicy(N.renderNumberPolicy({partStart:"50000",partEnd:"59999",status:"approved"}).replace("59999","6000")),/equal-width|Invalid|range/);
});

test("issued and voided part numbers remain consumed and prove provenance",()=>{
  const files=new Map<string,string>([[N.NUMBER_POLICY_PATH,approved("50000","59999")]]);
  const proposed=[{path:"Parts/50000.md",before:null,after:part("50000")}];
  const result=N.withNumberRegister(files,proposed,"ENG",new Date("2026-11-30T21:00:00Z"));
  assert.equal(result.length,2);
  const registered=N.parseNumberRegister(result[1]!.after);
  assert.deepEqual(registered.map(e=>[e.kind,e.number,e.status,e.path]),[["part","50000","issued","Parts/50000.md"]]);
  files.set(result[1]!.path,result[1]!.after);
  files.set(proposed[0]!.path,proposed[0]!.after);
  assert.equal(N.nextPartNumberFromFiles(files),"50001");
  assert.throws(()=>N.withNumberRegister(files,proposed,"ENG",new Date()),/already issued|already reserved|present/);
  files.delete(proposed[0]!.path);
  files.set(N.NUMBER_REGISTER_PATH,N.voidNumbers(files.get(N.NUMBER_REGISTER_PATH)!,new Set(["Parts/50000.md"])));
  assert.equal(N.parseNumberRegister(files.get(N.NUMBER_REGISTER_PATH))[0]!.status,"voided");
  assert.equal(N.nextPartNumberFromFiles(files),"50001","void must never recycle a part number");
  assert.equal(N.auditNumbers(files).length,0,"voided entry with no note is not a missing-note error");
});

test("one family master may have many revision notes without duplicating the business identity",()=>{
  const files=new Map<string,string>([[N.NUMBER_POLICY_PATH,approved("50000","59999")],
    ["Parts/50000.md",part("50000")],["Parts/50000 E.md",part("50000","E")]]);
  const a=N.auditNumbers(files);
  assert.deepEqual(a.map(x=>[x.issue,x.path]),[["unregistered","Parts/50000.md"]]);
  assert.equal(N.nextPartNumberFromFiles(files),"50001");
  assert.throws(()=>N.withNumberRegister(files,[{path:"Another/50000.md",before:null,after:part("50000")}],"ENG",new Date()),/present in vault/);
});

test("ECO date numbering stays sequential and never reuses a voided date suffix",()=>{
  const files=new Map<string,string>();
  const now=new Date(2026,10,30,9);
  assert.equal(N.nextEcoNumberFromFiles(files,now),"ECO-261130");
  const first=[{path:"Changes/ECO-261130.md",before:null,after:eco("ECO-261130")}];
  const changes=N.withNumberRegister(files,first,"ENG",now);
  files.set(first[0]!.path,first[0]!.after);
  files.set(N.NUMBER_REGISTER_PATH,changes[1]!.after);
  assert.equal(N.nextEcoNumberFromFiles(files,now),"ECO-261130-02");
  files.delete(first[0]!.path);
  files.set(N.NUMBER_REGISTER_PATH,N.voidNumbers(files.get(N.NUMBER_REGISTER_PATH)!,new Set([first[0]!.path])));
  assert.equal(N.nextEcoNumberFromFiles(files,now),"ECO-261130-02");
  const second=N.withNumberRegister(files,[{path:"Changes/ECO-261130-02.md",before:null,after:eco("ECO-261130-02")}],"ENG",now);
  const reg=N.parseNumberRegister(second[1]!.after);
  assert.deepEqual(reg.map(x=>[x.number,x.status]),[["ECO-261130","voided"],["ECO-261130-02","issued"]]);
});

test("registry reconciliation flags only real missing, unregistered, and duplicate master situations",()=>{
  const reg=N.renderNumberRegister([{kind:"part",number:"50000",path:"Parts/50000.md",by:"ENG",at:"2026-11-30",status:"issued"}]);
  const files=new Map<string,string>([[N.NUMBER_REGISTER_PATH,reg],
    ["Parts/50001.md",part("50001")],["Alt/50001.md",part("50001")]]);
  const findings=N.auditNumbers(files);
  assert.equal(findings.filter(f=>f.issue==="missing-note").length,1);
  assert.equal(findings.filter(f=>f.issue==="unregistered").length,2);
  assert.equal(findings.filter(f=>f.issue==="duplicate-master").length,2);
});

test("interactive consecutive issue rechecks existing and consumed numbers; no stale or skipped PN",()=>{
 const files=new Map<string,string>([[N.NUMBER_POLICY_PATH,approved("50000","59999")]]);
 assert.doesNotThrow(()=>N.assertSequentialPartIssues(files,[{before:null,after:part("50000")},{before:null,after:part("50001")}]));
 assert.throws(()=>N.assertSequentialPartIssues(files,[{before:null,after:part("50001")}]),/consecutive/);
 files.set("Parts/50000.md",part("50000"));
 assert.throws(()=>N.assertSequentialPartIssues(files,[{before:null,after:part("50000")}]),/consecutive/);
 assert.doesNotThrow(()=>N.assertSequentialPartIssues(files,[{before:null,after:part("50001")}]));
});
