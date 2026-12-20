import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {inspectProviderCandidate} from "./windows-provider-diagnostic.mjs";

function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-provider-review-")));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const {publicKey,privateKey}=generateKeyPairSync("ed25519");
 const binary=Buffer.from("Synthetic inert bytes, deliberately not executable.");
 const hash=createHash("sha256").update(binary).digest("hex");
 const manifest={schema:"mdse-provider-candidate/1",purpose:"candidate-review-only",release:"0.0.1",sourceCommit:"a".repeat(40),platform:"win32",arch:"x64",minimumNapi:8,contractVersion:1,filename:"mdse_directory_provider.node",size:binary.length,sha256:hash};
 const policy={purpose:"candidate-review-only",publicKey,release:manifest.release,sourceCommit:manifest.sourceCommit,artifactSha256:hash,contractVersion:1};
 const file=path.join(root,manifest.filename);fs.writeFileSync(file,binary,{flag:"wx"});
 const input=(m=manifest)=>{const manifestBytes=Buffer.from(JSON.stringify(m));return {installationRoot:root,manifestBytes,signature:sign(null,manifestBytes,privateKey),policy};};
 const held=(i,reason)=>{const r=inspectProviderCandidate(i);assert.equal(r.status,"held");assert.equal(r.holds[0],reason);assert.equal(r.integrityVerified,false);assert.equal(r.authorizesWrite,false);assert.equal(r.nativeLoaded,false);};
 return {root,file,binary,manifest,policy,input,held,privateKey};
}
test("candidate diagnostic verifies inert artifact without executing it or granting trust",t=>{
 const f=fixture(t),r=inspectProviderCandidate(f.input());
 assert.equal(r.status,"integrity-verified-review-required");assert.equal(r.integrityVerified,true);
 assert.equal(r.hostCompatible,process.platform==="win32"&&process.arch==="x64"&&Number(process.versions.napi)>=8);
 for(const flag of ["publisherTrustVerified","installationTrustVerified","nativeLoaded","authorizesWrite","productionQualified"])assert.equal(r[flag],false);
 assert(!JSON.stringify(r).includes(f.root));assert.deepEqual(fs.readFileSync(f.file),f.binary);
});
test("candidate diagnostic rejects untrusted input, incorrect pins and ambiguous signed data",t=>{
 const f=fixture(t),ok=f.input(),other=generateKeyPairSync("ed25519");
 f.held({...ok,policy:{...f.policy,publicKey:other.publicKey}},"manifest-signature-invalid");
 f.held({...ok,policy:{...f.policy,publicKey:null}},"independent-review-policy-required");
 f.held({...ok,policy:{...f.policy,artifactSha256:"0".repeat(64)}},"expected-pin-mismatch");
 f.held(f.input({...f.manifest,release:"0.0.2"}),"expected-pin-mismatch");
 f.held(f.input({...f.manifest,purpose:"synthetic-ci-only"}),"manifest-scope-invalid");
 f.held(f.input({...f.manifest,filename:"../outside.node"}),"artifact-metadata-invalid");
 f.held(f.input({...f.manifest,arch:"arm64"}),"artifact-metadata-invalid");
 const manifestBytes=Buffer.from(JSON.stringify(f.manifest).replace('"release":"0.0.1"','"release":"0.0.1","release":"0.0.1"'));
 f.held({...ok,manifestBytes,signature:sign(null,manifestBytes,f.privateKey)},"manifest-representation-invalid");
});
test("candidate diagnostic rejects altered or unexpected files and never repairs them",t=>{
 const f=fixture(t),ok=f.input();
 const changed=Buffer.from(f.binary);changed[0]^=1;fs.writeFileSync(f.file,changed);
 f.held(ok,"binary-digest-mismatch");assert.deepEqual(fs.readFileSync(f.file),changed);
 fs.writeFileSync(f.file,f.binary);fs.writeFileSync(path.join(f.root,"unexpected.txt"),"extra");
 f.held(ok,"unexpected-installation-contents");
 fs.unlinkSync(path.join(f.root,"unexpected.txt"));fs.unlinkSync(f.file);
 f.held(ok,"unexpected-installation-contents");assert.deepEqual(fs.readdirSync(f.root),[]);
});
test("candidate diagnostic rejects hard-linked artifact and aliased install path",t=>{
 const f=fixture(t),ok=f.input(),other=f.root+"-link";
 t.after(()=>fs.rmSync(other,{force:true}));fs.linkSync(f.file,other);
 f.held(ok,"unsafe-binary-identity-or-size");
 fs.unlinkSync(other);
 f.held({...ok,installationRoot:f.root+path.sep+"."},"noncanonical-installation-path");
});
