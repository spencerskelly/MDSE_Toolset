import test from "node:test";
import assert from "node:assert/strict";
import {validateResolutionWorkspace} from "../src/resolution_validation.ts";
const note=(id:string,uid:string,tail="")=>"---\ntype: Object\nid: "+id+"\nuid: "+uid+"\nstatus: Draft\ntags: []\n"+tail+"---\n# Example\n";
const uid="20261206120000000abcdefghijklm", path="Engineering/Controller.md", base=note("OBJ-00001",uid);
test("workspace validation binds current source and blocks duplicate identities",async()=>{
 const files=new Map([[path,base]]);
 const a=await validateResolutionWorkspace(files,path,base);
 assert.deepEqual(a.issues,[]);assert.ok(a.fingerprint);
 files.set("Engineering/Other.md",note("OBJ-00001",uid));
 const b=await validateResolutionWorkspace(files,path,base);
 assert.ok(b.issues.some(x=>x.includes("Duplicate UID")));assert.ok(b.issues.some(x=>x.includes("Duplicate ID")));assert.notEqual(b.fingerprint,a.fingerprint);
});
test("unresolved affected relationship and unindexed target block validation",async()=>{
 const files=new Map([[path,base]]);
 const r=await validateResolutionWorkspace(files,path,note("OBJ-00001",uid,'trace: "[[Missing]]"\n'));
 assert.ok(r.issues.some(x=>x.includes("Unresolved relationship")));
 assert.ok((await validateResolutionWorkspace(files,path,"not a record")).issues.length);
});
