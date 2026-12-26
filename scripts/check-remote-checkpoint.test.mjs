import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const checker=fileURLToPath(new URL("./check-remote-checkpoint.mjs",import.meta.url));
test("checkpoint verifies exact clean remote and rejects dirty/stale/absent ref", () => {
  const root=mkdtempSync(join(tmpdir(),"mdse-checkpoint-"));
  try {
    const local=join(root,"local"), remote=join(root,"remote.git");
    const git=(cwd,...args)=>execFileSync("git",args,{cwd,stdio:"pipe"});
    git(root,"init","--bare",remote);git(root,"init","-b","main",local);
    git(local,"config","user.email","synthetic@example.invalid");git(local,"config","user.name","Fixture");
    writeFileSync(join(local,"test"),"one");git(local,"add","test");git(local,"commit","-m","one");
    git(local,"remote","add","origin",remote);git(local,"push","origin","main");
    const check=(branch="main")=>spawnSync(process.execPath,[checker,"origin",branch],{cwd:local,encoding:"utf8"});
    assert.equal(check().status,0);assert.equal(JSON.parse(check().stdout).sourceSynchronized,true);
    assert.notEqual(check("absent").status,0);
    writeFileSync(join(local,"test"),"two");assert.notEqual(check().status,0);
    git(local,"commit","-am","two");assert.notEqual(check().status,0);
    git(local,"push","origin","main");assert.equal(check().status,0);
  } finally {rmSync(root,{recursive:true,force:true});}
});
