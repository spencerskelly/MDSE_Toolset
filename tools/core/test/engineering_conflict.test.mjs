import test from "node:test";
import assert from "node:assert/strict";
import {engineeringNoteReview} from "../src/engineering_conflict.ts";
const note="---\ntype: Object\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\npartNumber: 42000001\nrevision: A\ndescription: Original controller\nbusinessLine: MHE\n---\n## Notes\nOriginal notes\n";
test("independent descriptive scalar changes produce a source-preserving draft only",()=>{
 const a=note.replace("Original controller","Updated controller"),b=note.replace("MHE","GSE");
 const r=engineeringNoteReview(note,a,b);
 assert.deepEqual(r.rows.map(x=>[x.key,x.state]),[["description","first-only"],["businessLine","second-only"]]);
 assert.equal(r.candidate,a.replace("MHE","GSE"));assert.deepEqual(r.issues,[]);
});
test("identity, revision, lifecycle and body changes cannot produce draft merge",()=>{
 for(const [old,next] of [["revision: A","revision: B"],["status: Draft","status: Active"],["uid: 20261206120000000abcdefghijklm","uid: 20261206120000001abcdefghijklm"],["Original notes","Modified notes"]]){
  const r=engineeringNoteReview(note,note.replace(old,next),note);assert.equal(r.candidate,null);assert.ok(r.rows.some(x=>x.protected));
 }
});
test("same-property competition, complex YAML and unsupported syntax remain manual",()=>{
 const a=note.replace("Original controller","Controller A"),b=note.replace("Original controller","Controller B");
 assert.equal(engineeringNoteReview(note,a,b).rows[0].state,"competing");assert.equal(engineeringNoteReview(note,a,b).candidate,null);
 assert.equal(engineeringNoteReview(note,note.replace("tags: []","tags:\n  - alpha"),note).candidate,null);
 const duplicate=note.replace("revision: A","revision: A\nrevision: B");
 assert.match(engineeringNoteReview(note,duplicate,note).issues[0],/Duplicate/);
});
test("CRLF preserved; absent UID and additions cannot produce candidate",()=>{
 const base=note.replace(/\n/g,"\r\n"),a=base.replace("Original controller","New controller");
 assert.equal(engineeringNoteReview(base,a,base).candidate,a);
 assert.equal(engineeringNoteReview(note,note.replace("businessLine: MHE\n",""),note).candidate,null);
 assert.equal(engineeringNoteReview(note,note.replace("businessLine: MHE","businessLine: UNKNOWN"),note).candidate,null);
 const noUid=note.replace(/^uid:.*\n/m,"");assert.equal(engineeringNoteReview(noUid,noUid.replace("MHE","GSE"),noUid).candidate,null);
});
