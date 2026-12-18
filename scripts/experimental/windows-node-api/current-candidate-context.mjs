// Current-source native investigation only. No runtime loader or release authority.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";

export function assertCurrentCandidate(stage){
 assert.equal(process.platform,"win32");
 assert.equal(process.env.GITHUB_ACTIONS,"true");
 assert.equal(process.env.GITHUB_REPOSITORY,"spencerskelly/MDSE_Toolset");
 assert.match(process.env.GITHUB_REF??"",/^refs\/heads\/investigation\/windows-provider\/[^/]+$/);
 assert.match(process.env.GITHUB_SHA??"",/^[a-f0-9]{40}$/);
 const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
 const root=fs.realpathSync.native(process.cwd());
 assert(path.basename(root).startsWith("mdse-provider-core-candidate-"));
 assert.equal(fs.realpathSync.native(path.dirname(root)),fs.realpathSync.native(process.env.RUNNER_TEMP));
 assert.equal(fs.realpathSync.native(git("rev-parse","--show-toplevel")),root);
 assert(fs.statSync(".git").isFile());
 assert.equal(git("branch","--show-current"),"");
 assert.equal(git("rev-parse","HEAD"),process.env.GITHUB_SHA);
 assert.equal(git("diff","--cached","--name-only"),"");
 assert.equal(git("ls-files","--others","--exclude-standard"),"");
 assert.equal(fs.readFileSync("package.json","utf8").trim(),git("show","HEAD:package.json"));
 const expected=[]; // Core port is now committed; only staging/lease experiments may patch the checkout.
 assert(["stage","lease"].includes(stage));
 if(stage==="lease")expected.push("scripts/isolated-stage-host.mjs","tools/core/test/isolated_stage.test.mjs");
 const actual=git("diff","--name-only","HEAD").split(/\r?\n/).filter(Boolean).sort();
 assert.deepEqual(actual,expected.sort(),"Unexpected disposable candidate changes");
 console.log("Current-source synthetic boundary "+stage+" at "+process.env.GITHUB_SHA);
}
