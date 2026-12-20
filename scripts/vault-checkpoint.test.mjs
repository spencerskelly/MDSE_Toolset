import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createVaultCheckpoint,verifyVaultCheckpoint,requireCurrentVaultCheckpoint,restoreVaultCheckpoint,verifyPreservedVaultData,vaultCheckpointInventory} from "./vault-checkpoint.mjs";
function fixture(t){
 const temp=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"mdse-checkpoint-")));t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const vault=path.join(temp,"Vault"),backup=path.join(temp,"Backup"),restore=path.join(temp,"Restore");
 fs.mkdirSync(vault);
 const write=(p,b)=>{const dest=path.join(vault,...p.split("/"));fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,b);};
 for(const [p,b] of Object.entries({".vault.yaml":"vault_uid: 20261219000000000aaaaaaaaaaaaa\nschema: mdse-vault/0.1\n",".git/config":"synthetic git metadata",".obsidian/plugins/mdse-workbench/data.json":"{\"personal\":true}",".mdse/local/draft.sqlite":Buffer.from([0,1,2,255]),"_ops/ImportReceipts/old.json":"synthetic receipt","Parts/Legacy.md":"---\nuid: 20261219000000001aaaaaaaaaaaaa\nrevision: A\n---\nExisting engineer content","Redlines/working.pdf":Buffer.from([0,37,80,68,70,255])}))write(p,b);
 fs.mkdirSync(path.join(vault,"Empty"));
 return {vault,backup,restore,write};
}
test("checkpoint captures and restores all local bytes, hidden data, history and empty directories",t=>{
 const f=fixture(t),before=vaultCheckpointInventory(f.vault),r=createVaultCheckpoint(f.vault,f.backup);
 assert.deepEqual(r.manifest.files,before);
 assert.equal(requireCurrentVaultCheckpoint(f.vault,f.backup).manifestSha256,r.manifestSha256);
 assert.throws(()=>createVaultCheckpoint(f.vault,f.backup),/New separate/);
 restoreVaultCheckpoint(f.backup,f.restore);
 assert.deepEqual(vaultCheckpointInventory(f.restore),before);
 assert.throws(()=>restoreVaultCheckpoint(f.backup,f.restore),/New separate/);
 assert.throws(()=>restoreVaultCheckpoint(f.backup,path.join(f.vault,"Inside")),/separate/);
 assert(!fs.existsSync(path.join(f.vault,"Inside")));
 f.write("Parts/Legacy.md","updated after checkpoint");
 assert.throws(()=>requireCurrentVaultCheckpoint(f.vault,f.backup),/does not match/);
 assert.throws(()=>verifyPreservedVaultData(f.vault,r,new Set([".vault.yaml"])),/non-deployment data changed/);
});
test("checkpoint tamper, active lease, nested destination and redirects are held",t=>{
 const f=fixture(t);assert.throws(()=>createVaultCheckpoint(f.vault,path.join(f.vault,"Backup")),/New separate/);
 f.write(".mdse/workspace-lease.json","occupied");assert.throws(()=>createVaultCheckpoint(f.vault,f.backup),/Active or held/);
 fs.unlinkSync(path.join(f.vault,".mdse","workspace-lease.json"));
 createVaultCheckpoint(f.vault,f.backup);
 fs.appendFileSync(path.join(f.backup,"files","Parts","Legacy.md"),"tamper");
 assert.throws(()=>verifyVaultCheckpoint(f.backup),/mismatch/);
 assert.throws(()=>restoreVaultCheckpoint(f.backup,f.restore),/mismatch/);
 assert(!fs.existsSync(f.restore));
});
