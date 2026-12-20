import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {verifyDesktopPilotBinding,withDesktopPilotHost,activateWindowsDesktopPilot} from "./experimental/windows-actual-root/desktop-activation.mjs";
const artifact={release:"0.20.123",sourceCommit:"a".repeat(40),sha256:"b".repeat(64)};
const key=generateKeyPairSync("ed25519"),now=new Date("2026-12-19T12:00:00.000Z");
const pin="1".repeat(16)+":"+"2".repeat(32);
const binding={schema:"mdse-desktop-pilot-binding/1",purpose:"desktop-pilot-only",release:artifact.release,sourceCommit:artifact.sourceCommit,artifactSha256:artifact.sha256,issuedAt:"2026-12-19T00:00:00.000Z",expiresAt:"2026-12-20T00:00:00.000Z",bindings:[{scope:"vault",root:"C:\\SyntheticVault",rootIdentity:pin}]};
function inputs(value=binding){
 const bindingBytes=Buffer.from(JSON.stringify(value));
 return {bindingBytes,bindingSignature:sign(null,bindingBytes,key.privateKey),bindingPolicy:{purpose:"desktop-pilot-only",publicKey:key.publicKey,manifestSha256:createHash("sha256").update(bindingBytes).digest("hex")},artifact,now};
}
test("signed private pilot root list pins exact native artifact and valid time window",()=>{
 const x=verifyDesktopPilotBinding(inputs());assert.deepEqual(x.bindings,binding.bindings);
 assert(Object.isFrozen(x.bindings[0]));
 for(const value of [{...binding,artifactSha256:"c".repeat(64)},{...binding,expiresAt:"2026-12-19T10:00:00.000Z"},{...binding,bindings:[...binding.bindings,...binding.bindings]},{...binding,bindings:[{scope:"redline-output",root:"C:\\Synthetic",rootIdentity:pin}]}])
  assert.throws(()=>verifyDesktopPilotBinding(inputs(value)));
 const i=inputs();i.bindingBytes=Buffer.concat([i.bindingBytes,Buffer.from(" ")]);assert.throws(()=>verifyDesktopPilotBinding(i),/pin mismatch/);
 assert.throws(()=>activateWindowsDesktopPilot({}),/trust callback/);
});
test("private entrypoint supplies host before plugin startup and holds on mismatch",async()=>{
 const calls=[],root="C:\\SyntheticVault",port={canonicalRoot:root},host={portFor:()=>port};
 class Plugin{app={vault:{adapter:{getBasePath:()=>root}}};async onload(){calls.push(this.desktopDirectoryHost===host?"bound":"held");}}
 const Good=withDesktopPilotHost(Plugin,async actual=>{assert.equal(actual,root);return host;});await new Good().onload();
 const Bad=withDesktopPilotHost(Plugin,async()=>{throw Error("private detail");},msg=>calls.push(msg));await new Bad().onload();
 const Wrong=withDesktopPilotHost(Plugin,async()=>({portFor:()=>({canonicalRoot:"other"})}));await new Wrong().onload();
 assert.deepEqual(calls,["bound","Desktop pilot activation held","held","held"]);
});
