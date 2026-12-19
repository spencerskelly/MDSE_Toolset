import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import {mkdtempSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {isolatedStageHost} from "../../../scripts/isolated-stage-host.mjs";

test("explicit staging port rejects a foreign Git root before new staging side effects",async t=>{
 const root=mkdtempSync(join(tmpdir(),"mdse-stage-root-"));t.after(()=>rmSync(root,{recursive:true,force:true}));
 execFileSync("git",["-C",root,"init","--initial-branch=fixture"],{stdio:"ignore"});
 const provider={canonicalRoot:fs.realpathSync.native(root),registerCreatedDirectory(){assert.fail("wrong root registration")},flushDirectory(){assert.fail("wrong root flush")}};
 assert.throws(()=>isolatedStageHost(root,{planPath:join(root,".git","plan.json"),validate:async()=>assert.fail(),directoryProvider:provider}),/provider root mismatch/);
 assert(!existsSync(join(root,".git","mdse-private-stage")));
});
