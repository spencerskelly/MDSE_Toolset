import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {inspectWorkspaceJournalHolds,assertWorkspaceJournalReady} from "../src/workspace_journal_holds.ts";
import {gitScopeFingerprint} from "../src/git_operation_journal.ts";
import {documentParentEvidence,documentParentHash} from "../src/document_parent_recovery.ts";
import {transactionEvidenceStore} from "../src/transaction_evidence.ts";
import {Sha256} from "../../importer/src/sha256.ts";
const tx="TX-123-0123456789abcdef",id="document-000001",hash="a".repeat(64),git="git-operation-0001";
function fixture(t){
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-holds-"));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const put=(p,o)=>{const f=path.join(root,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify(o));};
 return {root,put,inspect:()=>inspectWorkspaceJournalHolds(fs,path,root),ready:()=>assertWorkspaceJournalReady(fs,path,root)};
}
const docData={schema:1,notePath:"Parts/A.md",before:"old",after:"new",uid:"synthetic",actor:"engineer-a",at:"2026-12-07",ref:{root:"vault",file:"Documents/Managed/"+hash+"/A.pdf",sha256:hash},sha256:hash,action:"create"};
const gitIntent={schema:1,id:git,operation:"commit",actor:"engineer-a",at:"2026-12-07",branch:"main",localHead:"a".repeat(40),intendedHead:"b".repeat(40),remoteHead:null,scopeFingerprint:hash,endpointFingerprint:null};
test("empty journals clear without creating files",async t=>{
 const f=fixture(t);assert.equal((await f.ready()).state,"clear");assert.deepEqual(fs.readdirSync(f.root),[]);
});
test("all four journal classes are reported independently and block ordinary mutations",async t=>{
 const f=fixture(t);
 f.put("_ops/Transactions/"+tx+"/prepared.json",{meta:{id:tx},operations:[{path:"Parts/A.md",before:"old",after:"new"}]});
 f.put("_ops/ImportReceipts/"+hash+".intent.json",{schema:2,packageFingerprint:hash});
 f.put(".mdse/document-operations/"+id+".intent.json",{...docData,fingerprint:await gitScopeFingerprint(docData)});
 f.put(".mdse/sync-journal/"+git+".intent.json",gitIntent);
 const result=await f.inspect();assert.equal(result.state,"held");assert.deepEqual(result.holds.map(h=>h.kind),["transaction","import","document","git"]);
 await assert.rejects(f.ready(),/Workspace integrity held/);
});
test("terminal document and Git evidence plus legacy import remains readable",async t=>{
 const f=fixture(t);
 f.put(".mdse/document-operations/"+id+".intent.json",{...docData,fingerprint:await gitScopeFingerprint(docData)});
 f.put(".mdse/document-operations/"+id+".outcome.json",{state:"verified",detail:"Verified"});
 f.put(".mdse/sync-journal/"+git+".intent.json",gitIntent);
 f.put(".mdse/sync-journal/"+git+".outcome.json",{schema:1,id:git,state:"verified",at:"2026-12-07"});
 f.put("_ops/ImportReceipts/"+hash+".json",{schema:1,packageFingerprint:hash,decision:"approved",actor:"engineer-a",at:"2026-12-07"});
 const result=await f.ready();assert.deepEqual(result.legacyImports,[hash]);assert.equal(result.authorizesWrite,false);
});
test("orphaned outcome, malformed files and invalid document fingerprint hold",async t=>{
 const f=fixture(t);
 f.put(".mdse/document-operations/"+id+".outcome.json",{state:"verified",detail:"Verified"});
 f.put(".mdse/sync-journal/unknown.json",{});
 assert.deepEqual((await f.inspect()).holds.map(h=>h.kind),["document","git"]);
 f.put(".mdse/document-operations/"+id+".intent.json",{...docData,fingerprint:"bad"});
 assert.match((await f.inspect()).holds[0].detail,/fingerprint/);
});
test("symlink or directory substituted for journal record fails closed",async t=>{
 const f=fixture(t);fs.mkdirSync(path.join(f.root,".mdse/document-operations"),{recursive:true});
 fs.mkdirSync(path.join(f.root,".mdse/document-operations",id+".intent.json"));
 assert.equal((await f.inspect()).holds[0].kind,"document");
});


test("shared gate accepts only parent resolution bound to real retained completed children",async t=>{
 const f=fixture(t),binary="TX-124-1111111111111111",note="TX-125-2222222222222222",bytes=new Uint8Array([1,2,3]),sha=new Sha256().update(bytes).hex(),file="Documents/Managed/"+sha+"/A.pdf",notePath="Parts/A.md";
 const data={...docData,uid:"20261206120000000abcdefghijklm",ref:{kind:"drawing",root:"vault",file,sha256:sha,size:3},sha256:sha,childTransactions:{binary,note}};
 const p={...data,fingerprint:await gitScopeFingerprint(data)},base=".mdse/document-operations/"+id,raw=JSON.stringify(p),out=JSON.stringify({state:"review",detail:"Interrupted"});
 f.put(base+".intent.json",p);f.put(base+".outcome.json",JSON.parse(out));
 const meta=tx=>({id:tx,actor:data.actor,at:"2026-12-07T00:00:00Z",context:"fixture",capability:"fixture"});
 const b="_ops/Transactions/"+binary,n="_ops/Transactions/"+note;
 f.put(b+"/prepared.json",{meta:meta(binary),kind:"binary-create-v1",path:file,beforeHash:null,afterHash:sha,afterSize:3,afterArchive:b+"/after.bin"});
 fs.writeFileSync(path.join(f.root,b,"after.bin"),bytes);
 f.put(n+"/prepared.json",{meta:meta(note),operations:[{path:notePath,before:data.before,after:data.after}]});
 for(const [tx,rel] of [[binary,file],[note,notePath]])f.put("_ops/Transactions/"+tx+"/receipt.json",{id:tx,state:"completed",attempted:[rel],verified:[rel],conflicts:[]});
 const store=transactionEvidenceStore(fs,path,f.root),preview=await documentParentEvidence(id,raw,out,async tx=>store.inspectHistoricalCompletedChild(tx));
 assert.equal((await f.inspect()).holds[0].kind,"document");
 const r={...preview,actor:"reviewer-a",reason:"Synthetic review",at:"2026-12-07T00:00:00Z",sourceWrites:false,releasesProduct:false};
 f.put(base+".resolution.json",r);await f.ready();
 f.put(base+".outcome.json",{state:"review",detail:"changed"});assert.equal((await f.inspect()).holds[0].kind,"document");
 f.put(base+".outcome.json",JSON.parse(out));await f.ready();
 fs.writeFileSync(path.join(f.root,b,"after.bin"),new Uint8Array([9]));
 assert.deepEqual((await f.inspect()).holds.map(h=>h.kind),["transaction","document"]);
});

test("document parent hashes are exact SHA-256 digests rather than format predicates",()=>{
 assert.equal(documentParentHash("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
 assert.equal(documentParentHash(""),"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
});


test("private staging inventory holds without a native reader; ordinary non-Git vault remains readable",async t=>{
 const f=fixture(t);fs.mkdirSync(path.join(f.root,".git","mdse-private-stage"),{recursive:true});
 assert.deepEqual((await f.inspect()).holds.map(h=>h.kind),["private-stage"]);
 await assert.rejects(f.ready(),/native Git access/);
});
test("linked Git metadata without a qualified reader is held rather than silently skipped",async t=>{
 const f=fixture(t);fs.writeFileSync(path.join(f.root,".git"),"gitdir: ../external\n");
 assert.equal((await f.inspect()).holds[0].kind,"private-stage");
});

test("interrupted legacy browser import holds desktop mutations; terminal evidence permits ordinary writes",async t=>{
 const f=fixture(t),id="TX-123-1111111111111111",folder="99_System/11_Import/Import 2026-12-07 12.00 "+id,rel="Parts/A.md";
 const intent={meta:{id,actor:"engineer",context:"Importer guarded write",at:"2026-12-07T00:00:00Z"},operations:[{path:rel,beforeHash:null,afterHash:"a".repeat(64),beforeArchive:null}]};
 f.put(folder+"/prepared.json",intent);
 assert.deepEqual((await f.inspect()).holds.map(h=>h.kind),["browser-import"]);
 await assert.rejects(f.ready(),/browser-import/);
 f.put(folder+"/receipt.json",{id,state:"completed",attempted:[rel],verified:[rel],conflicts:[]});
 await f.ready();
 f.put(folder+"/receipt.json",{id,state:"completed",attempted:[rel],verified:[],conflicts:[]});
 await assert.rejects(f.ready(),/receipt does not match/);
});
test("partial legacy archive creation remains held; unrelated import check reports are ignored",async t=>{
 const f=fixture(t);
 f.put("99_System/11_Import/Import Check 2026.md",{});
 await f.ready();
 f.put("99_System/11_Import/Import 2026 TX-123-1111111111111111/Replaced/Parts/A.md",{});
 assert.equal((await f.inspect()).holds[0].kind,"browser-import");
});
test("a SharePoint vault's checks include this PC's logs and read import logs from there (D-0201)",async()=>{
 const vault=fs.mkdtempSync(path.join(tmpdir(),"mdse-sp-vault-")),local=fs.mkdtempSync(path.join(tmpdir(),"mdse-sp-logs-"));
 const id="TX-1-2222222222222222";
 fs.mkdirSync(path.join(local,"_ops","Transactions",id),{recursive:true});
 fs.writeFileSync(path.join(local,"_ops","Transactions",id,"prepared.json"),JSON.stringify({meta:{id},operations:[{path:"Parts/A.md",before:null,after:"x"}]}));
 const held=await inspectWorkspaceJournalHolds(fs,path,vault,undefined,local);
 assert.ok(held.holds.some(h=>h.kind==="transaction"&&h.id===id&&/On this PC/.test(h.detail)));
 assert.equal((await inspectWorkspaceJournalHolds(fs,path,vault)).holds.length,0,"without the local folder the vault alone is clear");
 await assert.rejects(assertWorkspaceJournalReady(fs,path,vault,undefined,local),/On this PC/);
});
