import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {inlineScriptJson} from "../inline-script-json.mjs";
test("HTML script embedding preserves exact plugin bytes and prevents termination",()=>{
 const original={"main.js":"const page = '<script>hello</script>'; // </ScRiPt > <!-- <script\n\\u003c \u2028 \u2029"};
 const serialized=inlineScriptJson(original);
 assert.ok(!serialized.includes("<"));
 assert.deepEqual(JSON.parse(serialized),original);
 assert.equal(vm.runInNewContext("("+serialized+")")["main.js"],original["main.js"]);
});
