// Signed-manifest gate test using one disposable keypair and the exact built addon.
// The key is not a publisher identity; no key is retained, installed or shipped.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {verifySyntheticProvider,loadSyntheticProvider} from "./provider-load-gate.mjs";
const [binary,hash,...rest]=process.argv.slice(2);
assert.equal(rest.length,0);assert.match(hash,/^[a-f0-9]{64}$/);
const bytes=fs.readFileSync(binary);
assert.equal(createHash("sha256").update(bytes).digest("hex"),hash);
const {publicKey,privateKey}=generateKeyPairSync("ed25519");
const other=generateKeyPairSync("ed25519");
const sourceCommit="0123456789abcdef0123456789abcdef01234567"; // synthetic expected pin
const policy={purpose:"synthetic-ci-only",release:"fixture-1",sourceCommit,publicKey};
const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-loader-test-")));
const filename="mdse_directory_spike.node",file=path.join(root,filename);
const manifest={schema:"mdse-provider-load/1",purpose:"synthetic-ci-only",release:policy.release,
 sourceCommit,platform:"win32",arch:"x64",minimumNapi:8,contractVersion:1,filename,size:bytes.length,sha256:hash};
function input(m=manifest,key=privateKey,p=policy){
 const manifestBytes=Buffer.from(JSON.stringify(m));
 return {installationRoot:root,manifestBytes,signature:sign(null,manifestBytes,key),policy:p};
}
const cases=[];
function refusal(name,value,pattern){
 assert.throws(()=>verifySyntheticProvider(value),pattern);
 cases.push(name+": refused");
}
try{
 fs.writeFileSync(file,bytes,{flag:"wx"});
 const ok=input();
 refusal("wrong signer",input(manifest,other.privateKey),/signature invalid/);
 refusal("missing trust key",{...ok,policy:{...policy,publicKey:null}},/trust policy/);
 refusal("changed manifest",{...ok,manifestBytes:Buffer.from(JSON.stringify({...manifest,release:"altered"}))},/signature invalid/);
 refusal("production purpose",input({...manifest,purpose:"production"}),/manifest scope/);
 refusal("wrong release",input({...manifest,release:"wrong"}),/pin mismatch/);
 refusal("wrong source",input({...manifest,sourceCommit:"a".repeat(40)}),/pin mismatch/);
 refusal("wrong architecture",input({...manifest,arch:"arm64"}),/host mismatch/);
 refusal("wrong contract",input({...manifest,contractVersion:2}),/interface mismatch/);
 refusal("path in manifest",input({...manifest,filename:"../"+filename}),/metadata invalid/);
 refusal("wrong size",input({...manifest,size:bytes.length+1}),/identity or size/);
 refusal("wrong digest",input({...manifest,sha256:"0".repeat(64)}),/digest mismatch/);
 const malformed=Buffer.from(JSON.stringify(manifest).replace('"release":"fixture-1"','"release":"fixture-1","release":"fixture-1"'));
 refusal("duplicate manifest field",{...ok,manifestBytes:malformed,signature:sign(null,malformed,privateKey)},/representation invalid/);
 const extra=path.join(root,"unexpected.txt");
 fs.writeFileSync(extra,"synthetic",{flag:"wx"});
 try{refusal("unexpected file",ok,/installation contents/);}finally{fs.unlinkSync(extra);}
 fs.unlinkSync(file);
 refusal("missing binary",ok,/installation contents/);
 fs.writeFileSync(file,bytes,{flag:"wx"});
 const altered=Buffer.from(bytes);altered[altered.length-1]^=1;
 fs.writeFileSync(file,altered);
 refusal("modified binary",ok,/digest mismatch/);
 fs.writeFileSync(file,bytes);
 const pre=verifySyntheticProvider(ok);
 assert.equal(pre.sha256,hash);assert.equal(pre.authorizesWrite,false);
 const {addon,evidence}=loadSyntheticProvider(ok);
 assert.equal(evidence.sha256,hash);assert.equal(evidence.productionQualified,false);
 assert.equal(addon.probe().flushSucceeded,true);
 cases.push("signed synthetic load: passed");
 console.log(JSON.stringify({schema:"mdse-native-provider-load-gate-test/1",binarySha256:hash,
 syntheticOnly:true,authorizesWrite:false,productionQualified:false,powerLossQualified:false,cases},null,2));
}finally{
 // Windows holds loaded .node modules open until this process exits. Parent
 // build runner removes the fixture after exit; report the exact path only.
 console.log("MDSE-LOADER-FIXTURE:"+root);
}
