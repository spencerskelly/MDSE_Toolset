import test from "node:test";
import assert from "node:assert/strict";
import {makeEditExport,previewEditedCsv} from "./experimental/edit-roundtrip.mjs";
const input={vaultId:"vault-1",actor:"engineer",records:[
 {uid:"object-1",field:"description",revision:"A",impact:"routine",value:"001"},
 {uid:"object-1",field:"rating",revision:"A",impact:"controlled",value:10},
 {uid:"object-2",field:"notes",revision:null,impact:"review",value:"=formula"}
]};
test("Excel-compatible CSV uses stable mapping; routine and technical routes differ",()=>{
 const x=makeEditExport(input),edited=x.workingCsv.replace("text:001","text:002").replace("number:10","number:20").replace("text:=formula","text:changed");
 const p=previewEditedCsv(x.baseline,edited,input);
 assert.deepEqual(p.changes.map(c=>c.route),["routine-review","redline-or-eco","impact-review"]);
 assert.equal(p.changes[0].proposed,"002");assert.equal(p.authorizesWrite,false);
 assert.ok(x.workingCsv.includes("text:=formula"));
});
test("row order irrelevant, missing row never removal; conflict and already-current",()=>{
 const x=makeEditExport(input),[h,a,b,c]=x.workingCsv.trimEnd().split("\r\n");
 const edited=[h,b.replace("number:10","number:20"),a.replace("text:001","text:002")].join("\r\n");
 const current={...input,records:[{...input.records[0],value:"002"},{...input.records[1],value:30},input.records[2]]};
 const p=previewEditedCsv(x.baseline,edited,current);assert.deepEqual(p.changes.map(c=>c.state),["conflict","already-current","missing-row"]);
 assert.throws(()=>previewEditedCsv(x.baseline,[h,a,a,c].join("\r\n"),input),/duplicate/);
});
test("mapping, baseline, explicit clear, vault identity and revision guarded",()=>{
 const x=makeEditExport(input);
 assert.throws(()=>previewEditedCsv(x.baseline,x.workingCsv.replace("uid:object-1","uid:wrong"),input),/mapping/);
 assert.throws(()=>previewEditedCsv({...x.baseline,actor:"other"},x.workingCsv,input),/Baseline/);
 assert.throws(()=>previewEditedCsv(x.baseline,x.workingCsv.replace("text:001","null:"),input),/explicit clear/);
 const p=previewEditedCsv(x.baseline,x.workingCsv.replace('"keep","text:001"','"clear","null:"'),input);
 assert.equal(p.changes[0].proposed,null);
 assert.throws(()=>previewEditedCsv(x.baseline,x.workingCsv,{...input,vaultId:"different"}),/vault mismatch/);
});
