import test from "node:test";
import assert from "node:assert/strict";
import {inspectDeploymentJournal,DEPLOYMENT_JOURNAL_ROOT,deploymentTextHash,deploymentReleaseFingerprint,previewDeploymentTerminal,recordDeploymentTerminal} from "../src/deployment_journal.ts";
const id="TX-123-0123456789abcdef",name=id+".intent.json",root=DEPLOYMENT_JOURNAL_ROOT,op={path:".obsidian/app.json",before:"old",after:"new"};
const intent={schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[op]};
test("deployment hold remains until exact completion receipt is retained",async()=>{
 const data=new Map([[root+"/"+name,JSON.stringify(intent)]]),store={list:async()=>[...data.keys()].map(p=>p.slice(root.length+1)),read:async p=>data.get(p)??null};
 assert.equal((await inspectDeploymentJournal(store))[0].id,id);
 data.set(root+"/"+id+".receipt.json",JSON.stringify({id,state:"completed",attempted:[op.path],verified:[],conflicts:[]}));
 assert.equal((await inspectDeploymentJournal(store)).length,1);
 data.set(root+"/"+id+".receipt.json",JSON.stringify({id,state:"completed",attempted:[op.path],verified:[op.path],conflicts:[]}));
 assert.deepEqual(await inspectDeploymentJournal(store),[]);
 data.delete(root+"/"+name);assert.equal((await inspectDeploymentJournal(store)).length,1);
});


function recoveryFixture(){
 const unchanged=".obsidian/plugins/example/manifest.json",same='{"version":"1.2.0"}';
 const files=[{path:op.path,bundledHash:deploymentTextHash("new"),beforeHash:deploymentTextHash("old"),afterHash:deploymentTextHash("new")},{path:unchanged,bundledHash:deploymentTextHash(same),beforeHash:deploymentTextHash(same),afterHash:deploymentTextHash(same)}];
 const p={...intent,release:{schema:1,fingerprint:deploymentReleaseFingerprint(files),files}},data=new Map([[root+"/"+name,JSON.stringify(p)]]),live=new Map([[op.path,"new"],[unchanged,same]]);
 const host={list:async()=>[...data.keys()].map(k=>k.slice(root.length+1)),read:async k=>data.get(k)??null,readTarget:async k=>live.get(k)??null,verifyPinnedRelease:async fp=>assert.equal(fp,p.release.fingerprint),createExclusive:async(k,s)=>{assert(!data.has(k));data.set(k,s);}};
 return {host,p,data,live,unchanged,preview:()=>previewDeploymentTerminal(host,id)};
}
test("reviewed deployment after-state records historical disposition without changing configuration",async()=>{
 const f=recoveryFixture(),p=await f.preview(),original=new Map(f.data),live=new Map(f.live);
 assert.equal(p.disposition,"accept-after");assert.equal(p.authorizesWrite,false);
 const r=await recordDeploymentTerminal(f.host,p,"reviewer-a","Verified intended release",async()=>{});
 assert.equal(r.activatesPlugins,false);assert.equal(r.sourceWrites,false);assert.equal(r.releasesProduct,false);assert.deepEqual(f.live,live);
 for(const [k,v] of original)assert.equal(f.data.get(k),v);
 assert.deepEqual(await inspectDeploymentJournal(f.host),[]);
 f.live.set(op.path,"later");assert.deepEqual(await inspectDeploymentJournal(f.host),[]);
 await assert.rejects(f.preview(),/existing terminal/);
});
test("legacy, original, mixed and changed unchanged-component states remain held",async()=>{
 const f=recoveryFixture();f.data.set(root+"/"+name,JSON.stringify(intent));await assert.rejects(f.preview(),/pinned release witness unavailable/);
 f.data.set(root+"/"+name,JSON.stringify(f.p));f.live.set(op.path,"old");await assert.rejects(f.preview(),/Original state matches/);
 f.live.set(op.path,"new");f.live.set(f.unchanged,"external");await assert.rejects(f.preview(),/Mixed or unexpected/);
 assert(!f.data.has(root+"/"+id+".resolution.json"));
});
test("deployment recovery refuses wrong pinned release, stale preview and denied authority",async()=>{
 const f=recoveryFixture(),p=await f.preview(),verify=f.host.verifyPinnedRelease;
 f.host.verifyPinnedRelease=async()=>{throw Error("Pinned release payload differs");};await assert.rejects(f.preview(),/payload differs/);
 f.host.verifyPinnedRelease=verify;
 await assert.rejects(recordDeploymentTerminal(f.host,p,"reviewer-a","Review",async()=>{throw Error("Denied");}),/Denied/);
 let n=0;await assert.rejects(recordDeploymentTerminal(f.host,p,"reviewer-a","Review",async()=>{if(++n===2)f.live.set(f.unchanged,"external");}),/Mixed/);
 assert(!f.data.has(root+"/"+id+".resolution.json"));
});
test("historical deployment resolution holds on changed intent or contradictory receipt",async()=>{
 const f=recoveryFixture(),p=await f.preview();await recordDeploymentTerminal(f.host,p,"reviewer-a","Review",async()=>{});
 const k=root+"/"+name,old=f.data.get(k);
 f.data.set(k,old+" ");assert.equal((await inspectDeploymentJournal(f.host)).length,1);f.data.set(k,old);
 f.data.set(root+"/"+id+".receipt.json",JSON.stringify({id,state:"completed",attempted:[op.path],verified:[op.path],conflicts:[]}));
 assert.match((await inspectDeploymentJournal(f.host))[0].detail,/Contradictory/);
});
