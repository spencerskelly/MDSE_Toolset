import test from "node:test";
import assert from "node:assert/strict";
import {rmSync,copyFileSync,unlinkSync,existsSync} from "node:fs";
import {join} from "node:path";
import {openLineageFixture,provisionLineageFixture} from "./lineage-witness.mjs";
import {provisionSyntheticJournal} from "./native-journal.mjs";
const vaultId="synthetic-vault",path="Parts/A.md",b=s=>Buffer.from(s);
async function fixture(t){
 const f=await provisionLineageFixture(vaultId),handles=[];
 t.after(()=>{for(const h of handles)h.close();for(const p of [f.root,f.witness])rmSync(p,{recursive:true,force:true});});
 let content=b("old");
 const read=async()=>content,open=()=>{const h=openLineageFixture(f);handles.push(h);return h;};
 const plan={id:"operation-1",actor:"synthetic-user",context:"lineage fixture",targets:[{path,before:b("old"),after:b("new")}]};
 return {...f,open,read,plan,set:s=>content=b(s),journal:join(f.root,"journal.sqlite"),anchor:join(f.witness,"witness.sqlite")};
}
async function complete(f){const h=f.open();try{const g=await h.prepare(f.plan,f.read);f.set("new");await h.finish(g,f.read);}finally{h.close();}}
test("normal independent witness progression and reopen",async t=>{
 const f=await fixture(t);await complete(f);const h=f.open();assert.equal((await h.inspect(f.read)).state,"consistent");
});
test("restored older journal blocks even if engineering content matches older data",async t=>{
 const f=await fixture(t),backup=join(f.root,"backup.sqlite");copyFileSync(f.journal,backup);
 await complete(f);copyFileSync(backup,f.journal);f.set("old");
 const h=f.open();assert.equal((await h.inspect(f.read)).state,"blocked");
 await assert.rejects(h.prepare(f.plan,f.read),/diverge/);
});
test("restored older witness blocks even with matching current engineering data",async t=>{
 const f=await fixture(t),backup=join(f.witness,"backup.sqlite");copyFileSync(f.anchor,backup);
 await complete(f);copyFileSync(backup,f.anchor);
 const h=f.open();assert.equal((await h.inspect(f.read)).state,"blocked");
 await assert.rejects(h.prepare(f.plan,f.read),/diverge/);
});
test("new empty journal of same vault identity cannot substitute enrolled journal",async t=>{
 const f=await fixture(t),other=provisionSyntheticJournal(vaultId);t.after(()=>rmSync(other,{recursive:true,force:true}));
 copyFileSync(join(other,"journal.sqlite"),f.journal);
 const h=f.open();assert.match((await h.inspect(f.read)).issues[0],/lineage identity/);
 await assert.rejects(h.prepare(f.plan,f.read),/lineage identity/);
});
test("copy to another workspace cannot reuse original witness",async t=>{
 const f=await fixture(t),other=await fixture(t);
 copyFileSync(f.journal,other.journal);
 assert.throws(()=>openLineageFixture({...other,witness:f.witness}),/Workspace identity/);
});
test("missing witness never recreated by open",async t=>{
 const f=await fixture(t);unlinkSync(f.anchor);assert.throws(()=>f.open());assert.equal(existsSync(f.anchor),false);
});
test("failure between intent and witness commits returns no writer grant and blocks",async t=>{
 const f=await fixture(t),h=f.open();
 await assert.rejects(h.prepare(f.plan,f.read,()=>{throw Error("interrupted");}),/interrupted/);
 h.close();const k=f.open();assert.match((await k.inspect(f.read)).issues[0],/diverge/);
 await assert.rejects(k.prepare(f.plan,f.read),/diverge/);
 assert.equal((await f.read()).toString(),"old");
});
test("failure between receipt and witness commits blocks despite completed targets",async t=>{
 const f=await fixture(t),h=f.open(),g=await h.prepare(f.plan,f.read);f.set("new");
 await assert.rejects(h.finish(g,f.read,()=>{throw Error("interrupted");}),/interrupted/);
 h.close();const k=f.open();assert.match((await k.inspect(f.read)).issues[0],/diverge/);
 assert.equal((await f.read()).toString(),"new");
});
test("second cooperating witness writer cannot overlap preparation",async t=>{
 const f=await fixture(t),h=f.open(),k=f.open();let release,entered;
 const gate=new Promise(r=>release=r),ready=new Promise(r=>entered=r);
 const work=h.prepare(f.plan,async()=>{entered();await gate;return f.read();});
 await ready;
 try{await assert.rejects(k.prepare(f.plan,f.read),/locked|busy/i);}finally{release();}
 await work;assert.equal((await k.inspect(f.read)).pending.state,"before");
});
