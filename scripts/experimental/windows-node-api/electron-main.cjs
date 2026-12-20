// Actual Electron main-process test; no window, remote content or vault.
const {app} = require("electron");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const [binary,hash,profile,report,...rest] = process.argv.slice(2);
assert.equal(rest.length,0);
assert.equal(process.type,"browser");
assert.equal(process.versions.electron,"45.6.0");
assert.equal(process.platform,"win32");
assert.equal(process.arch,"x64");
assert(!process.env.ELECTRON_RUN_AS_NODE,"must use Electron main runtime");
assert(!fs.existsSync(profile),"profile must be fresh");
fs.mkdirSync(profile);
app.setPath("userData",profile);
app.setPath("sessionData",profile);
app.whenReady().then(async()=>{
    const {runLoadTests}=await import(pathToFileURL(path.join(__dirname,"load-check.mjs")).href);
    const result=runLoadTests(binary,hash);
    fs.writeFileSync(report,JSON.stringify({...result,host:"electron-main",processType:process.type},null,2),{flag:"wx"});
    app.exit(0);
}).catch(e=>{
    fs.writeFileSync(report,JSON.stringify({host:"electron-main",status:"failed",error:String(e.stack||e)},null,2),{flag:"wx"});
    app.exit(1);
});
