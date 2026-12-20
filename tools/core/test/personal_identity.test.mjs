import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {personalProfileUid,personalRegistry,requirePersonalPerson,selectPersonalDesktop,readPersonalDesktop,validatePersonalIdentity} from "../src/personal_identity.ts";
const uid="20261209000000000aaaaaaaaaaaaa",marker="vault_uid: "+uid+"\nauthor: aaaaaaaaaaaaa\ncollaboration: sharepoint\n";
const people=[["99_System/04_People/One.md",'---\nname: "Alice One"\nauthorCode: onealice-----\n---\n'],["99_System/04_People/Two.md",'---\nname: "Bob Two"\nauthorCode: twobob-------\n---\n'],["99_System/04_People/Three.md",'---\nname: "Carol Three"\nauthorCode: threecarol---\n---\n']];
test("profile identity and collision rules fail closed without changing legacy author",()=>{
 assert.equal(personalProfileUid("author: legacy"),null);assert.equal(personalProfileUid(marker),uid);
 assert.throws(()=>personalProfileUid(marker+"collaboration: sharepoint\n"),/ambiguous/);
 const rows=personalRegistry(people);assert.equal(requirePersonalPerson(rows,"alice one").code,"onealice-----");
 assert.throws(()=>requirePersonalPerson([...rows,{...rows[0],path:"duplicate"}],"Alice One"),/Expected one/);
 assert.throws(()=>requirePersonalPerson([...rows,{name:"Duplicate",code:"onealice-----",path:"duplicate"}],"Alice One"),/collision/);
 assert.throws(()=>validatePersonalIdentity({schema:1,vaultUid:"other",name:"Alice One",code:"onealice-----"},uid,rows),/Invalid/);
});
test("three PC profiles preserve shared marker, isolate identity and personal data, reopen",async t=>{
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-personal-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const vault=path.join(root,"vault");fs.mkdirSync(vault);const shared=new Map([[".vault.yaml",marker],...people]);
 const a={getBasePath:()=>vault,read:async p=>shared.get(p),exists:async p=>p==="99_System/04_People"||shared.has(p),list:async()=>({files:people.map(p=>p[0])})};
 for(const [i,name] of ["Alice One","Bob Two","Carol Three"].entries()){
  const base=path.join(root,"PC"+i);fs.mkdirSync(base);
  assert.equal((await readPersonalDesktop(a,fs,path,base)).author,"");
  const identity=await selectPersonalDesktop(a,fs,path,base,name),session=await readPersonalDesktop(a,fs,path,base);
  assert.equal(session.author,identity.code);
  await session.state.write("workbench-settings.json",JSON.stringify({owner:name}));
  await session.state.writeBinary(".mdse/workbench.db",new Uint8Array([i+1]).buffer);
  await session.state.writeBinary(".mdse/testbench.db",new Uint8Array([i+11]).buffer);
  assert.equal((await readPersonalDesktop(a,fs,path,base)).author,identity.code);
  assert.throws(()=>validatePersonalIdentity({...identity,code:"aaaaaaaaaaaaa"},uid,personalRegistry(people)),/mismatch/);
  await assert.rejects(selectPersonalDesktop(a,fs,path,base,name==="Alice One"?"Bob Two":"Alice One"),/Different local identity/);
 }
 for(const [i,name] of ["Alice One","Bob Two","Carol Three"].entries()){
  const s=await readPersonalDesktop(a,fs,path,path.join(root,"PC"+i));assert.equal(JSON.parse(await s.state.read("workbench-settings.json")).owner,name);assert.equal(new Uint8Array(await s.state.readBinary(".mdse/workbench.db"))[0],i+1);assert.equal(new Uint8Array(await s.state.readBinary(".mdse/testbench.db"))[0],i+11);
 }
 assert.equal(shared.get(".vault.yaml"),marker);assert.equal(fs.readdirSync(vault).length,0);
 await assert.rejects(selectPersonalDesktop(a,fs,path,vault,"Alice One"),/outside/);
});

import {planPersonalRegistration,applyPersonalRegistration} from "../src/personal_identity.ts";
const fullMarker=marker+"mdse_release: 0.20.71\n";
function registrationFixture(initial=fullMarker,records=people){
 const files=new Map([[".vault.yaml",initial],...records]),writes=[];
 const host={readMarker:async()=>files.get(".vault.yaml")??null,entries:async()=>[...files].filter(([p])=>p.startsWith("99_System/04_People/")),guard:async()=>{},read:async p=>files.get(p)??null,create:async(p,t)=>{if(files.has(p))throw Error("exists");writes.push(p);files.set(p,t);},replaceMarker:async(a,b)=>{assert.equal(files.get(".vault.yaml"),a);writes.push(".vault.yaml");files.set(".vault.yaml",b);}};
 return {files,writes,host};
}
const input={name:"Dan Four",code:"fourdan------",timezone:"UTC"};
test("preview then register, reuse existing code, reject stale snapshot and collisions",async()=>{
 const {files,writes,host}=registrationFixture(),plan=planPersonalRegistration(fullMarker,await host.entries(),input);
 assert.equal(plan.kind,"create");assert.equal(writes.length,0);
 const p=await applyPersonalRegistration(host,plan);assert.equal(p.code,input.code);assert.equal(files.get(".vault.yaml"),fullMarker);assert.equal(writes.length,1);
 await assert.rejects(applyPersonalRegistration(host,plan),/preview changed/);assert.equal(writes.length,1);
 const existing=planPersonalRegistration(fullMarker,await host.entries(),{...input,code:"aaaaaaaaaaaaa"});assert.equal(existing.kind,"existing");assert.equal(existing.person.code,input.code);
 assert.throws(()=>planPersonalRegistration(fullMarker,[...people],{...input,code:"onealice-----"}),/collision/);
 assert.throws(()=>planPersonalRegistration(fullMarker,[...people,["99_System/04_People/Other.md",'---\nname: "Other Person"\nauthorCode: otherperson--\npreviousCodes: [fourdan------]\n---\n']],input),/previousCodes/);
 assert.throws(()=>planPersonalRegistration(fullMarker,[...people,["99_System/04_People/dan four.md",null]],input),/path already exists/);
});
test("a Git vault is not a SharePoint profile; an unknown collaboration value is refused (GOV-032, D-0203)",()=>{
 assert.equal(personalProfileUid(fullMarker.replace("collaboration: sharepoint","collaboration: git")),null);
 assert.equal(personalProfileUid(fullMarker.replace("collaboration: sharepoint\n","")),null);
 assert.throws(()=>personalProfileUid(fullMarker.replace("collaboration: sharepoint","collaboration: dropbox")),/Unknown or ambiguous/);
});
