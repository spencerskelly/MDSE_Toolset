import test from "node:test";
import assert from "node:assert/strict";
import {reviewEcoAssignments} from "./release-eco-accountability.mjs";
import {readReleaseIdentityRegistry} from "./release-post-merge.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
const owner="engineera----",active="engineerb----",previous="engineerold--",inactive="engineerc----";
const uid=n=>"2026121912000000"+n+"engineera----";
const scope={eco:{uid:uid(1),number:"ECO-261219",path:"ECO/ECO-261219.md"},targets:[{uid:uid(2),path:"Parts/A.md",partNumber:"SYNTHETIC",revision:"A"}],changed:[{uid:uid(2),requiredPartDrive:true,after:{path:"Parts/A.md"}}]};
const authors=[{userId:1,code:owner,active:true,previousCodes:[]},{userId:2,code:active,active:true,previousCodes:[previous]},{userId:3,code:inactive,active:false,previousCodes:[]}];
const binding=provider=>({provider,host:provider+".example.test",projectId:123});
const registry=provider=>JSON.stringify({schema:1,instance:binding(provider).host,[provider==="github"?"repositoryId":"projectId"]:123,authors});
const row=person=>"| [[A|Part A]] | Alter (CL2) | A | A | "+person+" |";
function note(rows=[row(active)],ownerCode=owner){
 return ["---","type: Info","subtype: change","uid: "+uid(1),"id: ECO-00001","ecoNumber: ECO-261219","owner: "+ownerCode,"---","# Synthetic ECO","## Items","","| Item | Action | From | To | Responsible |","|---|---|---|---|---|",...rows,""].join("\n");
}
test("registered owner and responsible person resolve against both provider registries",()=>{
 for(const provider of ["github","gitlab"]){
  const r=reviewEcoAssignments(note(),scope,registry(provider),binding(provider));
  assert.equal(r.owner.userId,1);assert.equal(r.rows[0].responsible.userId,2);assert.deepEqual(r.findings,[]);
  assert.equal(r.liveMembershipVerified,false);assert.equal(r.authorizesEcoClosure,false);
 }
});
test("historical, inactive, unknown and invalid codes require review",()=>{
 for(const [person,expected] of [[previous,"HISTORICAL_AUTHOR_CODE"],[inactive,"INACTIVE_AUTHOR"],["unknown------","UNKNOWN_AUTHOR_CODE"],["","INVALID_AUTHOR_CODE"]]){
  const r=reviewEcoAssignments(note([row(person)]),scope,registry("github"),binding("github"));
  assert(r.findings.some(f=>f.code===expected),expected);
 }
});
test("duplicate, extra and missing assignments and ambiguous owners are visible",()=>{
 const r=reviewEcoAssignments(note([row(active),row(active),row(active).replace("[[A|","[[B|")]).replace("owner: "+owner,"owner: "+owner+"\nowner: "+active),scope,registry("github"),binding("github"));
 for(const c of ["MISSING_OR_AMBIGUOUS_OWNER","DUPLICATE_ITEM_ASSIGNMENT","ITEM_NOT_IN_DRIVES"])assert(r.findings.some(f=>f.code===c));
 const missing=reviewEcoAssignments(note([]),scope,registry("github"),binding("github"));
 for(const c of ["DRIVE_WITHOUT_RESPONSIBLE_ITEM","CHANGED_PART_WITHOUT_ASSIGNMENT"])assert(missing.findings.some(f=>f.code===c));
 assert.throws(()=>reviewEcoAssignments(note(),scope,registry("gitlab"),binding("github")));
});
test("registry reader pins protected base and ignores candidate and working tree changes",t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-eco-accounts-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","commit.gpgsign","false");git("config","core.autocrlf","false");
 for(const p of ["github","gitlab"])fs.writeFileSync(path.join(root,".mdse-"+p+"-identities.json"),registry(p));
 git("add",".");git("commit","-m","base");const base=git("rev-parse","HEAD");
 for(const p of ["github","gitlab"])fs.writeFileSync(path.join(root,".mdse-"+p+"-identities.json"),"invalid");
 git("add",".");git("commit","-m","candidate");
 for(const p of ["github","gitlab"]){const r=readReleaseIdentityRegistry(root,base,p);assert.equal(r.text,registry(p));assert.equal(r.blob,git("rev-parse",base+":.mdse-"+p+"-identities.json"));}
});
