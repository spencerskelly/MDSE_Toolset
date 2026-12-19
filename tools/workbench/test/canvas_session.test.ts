import test from "node:test";
import assert from "node:assert/strict";
import {canvasSessionPath,canvasScratchPath,PREVIEW_DIR} from "../src/canvas.ts";
test("scratch canvas names distinguish sessions and reject invalid identifiers",()=>{
 const a="a".repeat(32),b="b".repeat(32);
 assert.notEqual(canvasSessionPath(a,1),canvasSessionPath(b,1));
 assert.notEqual(canvasSessionPath(a,1),canvasSessionPath(a,2));
 assert.equal(canvasScratchPath(canvasSessionPath(a,1)),true);
 assert.equal(canvasScratchPath(PREVIEW_DIR.toUpperCase()+"/old.canvas"),true);
 assert.equal(canvasScratchPath("99_System/23_Saved_Views/old.canvas"),false);
 assert.throws(()=>canvasSessionPath("../outside",1));assert.throws(()=>canvasSessionPath(a,0));
});
