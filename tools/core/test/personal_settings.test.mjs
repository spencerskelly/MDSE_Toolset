import test from "node:test";
import assert from "node:assert/strict";
import {personalSettingsSession} from "../src/personal_settings.ts";
const fixture=(initial=null)=>{
 let stored=structuredClone(initial),writes=[];
 const host={read:async()=>structuredClone(stored),write:async v=>{stored=structuredClone(v);writes.push(stored);},verifyContext:async()=>{}};
 return {host,writes,get:()=>stored,set:v=>{stored=v;}};
};
test("missing settings load without mutation; queued snapshots preserve order and unknown fields",async()=>{
 const f=fixture({future:"keep",folder:"old"}),s=await personalSettingsSession(f.host),value={folder:"one"};
 assert.deepEqual(s.initial,{future:"keep",folder:"old"});
 const a=s.save(value);value.folder="two";const b=s.save(value);await Promise.all([a,b]);
 assert.deepEqual(f.writes,[{future:"keep",folder:"one"},{future:"keep",folder:"two"}]);
 await s.save(value);assert.equal(f.writes.length,2);
 const empty=fixture();const z=await personalSettingsSession(empty.host);assert.deepEqual(z.initial,{});assert.equal(empty.writes.length,0);
});
test("external settings edits held before write; queued retry cannot overwrite",async()=>{
 const f=fixture({owner:"one"}),s=await personalSettingsSession(f.host);f.set({owner:"external"});
 await assert.rejects(s.save({owner:"two"}),/changed since load/);
 await assert.rejects(s.save({owner:"three"}),/held/);assert.equal(f.writes.length,0);assert.deepEqual(f.get(),{owner:"external"});
});
test("context change at second check prevents writes",async()=>{
 const f=fixture({owner:"one"}),s=await personalSettingsSession(f.host);let n=0;
 f.host.verifyContext=async()=>{if(++n===2)throw Error("identity changed");};
 await assert.rejects(s.save({owner:"two"}),/identity changed/);assert.equal(f.writes.length,0);
});
test("failed readback holds session without automatic retry or rollback",async()=>{
 const f=fixture({owner:"one"}),s=await personalSettingsSession(f.host);
 f.host.write=async()=>{f.set({owner:"partial"});};
 await assert.rejects(s.save({owner:"two"}),/readback differs/);
 await assert.rejects(s.save({owner:"three"}),/held/);assert.deepEqual(f.get(),{owner:"partial"});
});
test("unsupported settings shape and lossy JSON rejected; semantic key ordering accepted",async()=>{
 const bad=fixture(["bad"]);await assert.rejects(personalSettingsSession(bad.host),/JSON object/);
 const f=fixture({a:1,b:{x:2,y:3}}),s=await personalSettingsSession(f.host);
 await assert.rejects(s.save({a:NaN}),/Invalid/);
 f.set({b:{y:3,x:2},a:1});await s.save({a:2});assert.deepEqual(f.get(),{a:2,b:{x:2,y:3}});
});
