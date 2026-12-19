import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {reviewSignedWorkspaceBinding} from "./git-workspace-binding-trust.mjs";
const {privateKey,publicKey}=generateKeyPairSync("ed25519");
const now=new Date("2026-12-18T12:00:00.000Z");
const expected={schema:1,userId:7,authorCode:"engineera----",vaultUid:"20261218000000000aaaaaaaaaaaaa",enrollmentId:"synthetic-enrollment-01"};
const rootIdentity="42:123",policyHash="a".repeat(64),markerHash="b".repeat(64);
function fixture(provider="github",changes={}){
 const p=provider==="github"?{schema:1,provider,host:"github.example.test",repository:"engineering/vault",repositoryId:123}:{schema:1,provider,host:"gitlab.example.test",projectId:123};
 const manifest={schema:"mdse-workstation-binding-candidate/1",purpose:"candidate-review-only",issuedAt:"2026-12-18T00:00:00.000Z",expiresAt:"2026-12-19T00:00:00.000Z",provider:p,expected,rootIdentity,policyHash,markerHash,...changes};
 const manifestBytes=Buffer.from(JSON.stringify(manifest)),signature=sign(null,manifestBytes,privateKey);
 const policy={purpose:"candidate-review-only",publicKey,manifestSha256:createHash("sha256").update(manifestBytes).digest("hex"),rootIdentity,policyHash,markerHash};
 const observation={schema:1,status:"binding-observed",provider,host:p.host,projectId:123,...expected,rootIdentity,policyHash,markerHash,baseline:"a".repeat(40),head:"b".repeat(40),authorizesWrite:false,authorizesMerge:false,productionQualified:false};
 return {manifestBytes,signature,policy,observation,now};
}
test("both signed provider configurations match only as review evidence",()=>{
 for(const p of ["github","gitlab"]){
  const r=reviewSignedWorkspaceBinding(fixture(p));assert.equal(r.status,"binding-matches-review-required",JSON.stringify(r));assert(r.signatureVerified&&r.bindingMatches);
  for(const k of ["authorizesWrite","authorizesMerge","productionQualified","installationTrustVerified"])assert.equal(r[k],false);
 }
});
test("modified bytes, wrong key, wrong independent digest or root refuse",()=>{
 const f=fixture(),other=generateKeyPairSync("ed25519").publicKey;
 for(const x of [{...f,manifestBytes:Buffer.concat([f.manifestBytes,Buffer.from(" ")])},{...f,policy:{...f.policy,publicKey:other}},{...f,policy:{...f.policy,manifestSha256:"f".repeat(64)}},{...f,policy:{...f.policy,rootIdentity:"42:456"}}])assert.equal(reviewSignedWorkspaceBinding(x).status,"held");
});
test("expired, future, overly long and wrong-purpose signed records refuse",()=>{
 for(const x of [fixture("github",{expiresAt:"2026-12-18T11:59:59.000Z"}),fixture("github",{issuedAt:"2026-12-18T13:00:00.000Z"}),fixture("github",{expiresAt:"2027-02-01T00:00:00.000Z"}),fixture("github",{purpose:"production"})])assert.equal(reviewSignedWorkspaceBinding(x).status,"held");
});
test("wrong provider, account, vault, enrollment, marker or claim of authority holds",()=>{
 const f=fixture();
 for(const bad of [{provider:"gitlab"},{host:"wrong.example.test"},{projectId:124},{userId:8},{authorCode:"engineerb----"},{vaultUid:"20261218000000000bbbbbbbbbbbbb"},{enrollmentId:"other-enrollment-01"},{markerHash:"c".repeat(64)},{authorizesWrite:true}]){
  const r=reviewSignedWorkspaceBinding({...f,observation:{...f.observation,...bad}});assert.equal(r.status,"held");assert.equal(r.authorizesWrite,false);
 }
});
