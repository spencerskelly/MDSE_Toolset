/* Child process for synthetic forced termination. No external paths accepted
 * by host; only an enrolled synthetic OS-temporary fixture can be opened. */
import {writeFileSync} from "node:fs";
import {openFilesystemFixture} from "./filesystem-transaction.mjs";
const modes=["before-prepare","after-prepare","after-create","during-modify","after-modify","after-delete","before-receipt","after-receipt"];
const [root,mode]=process.argv.slice(2);
if(process.argv.length!==4||!modes.includes(mode))throw Error("Synthetic fixture and interruption point required");
const host=openFilesystemFixture(root);
try{
 await host.execute(point=>{
  if(point!==mode)return;
  writeFileSync(2,"CRASH-POINT:"+point+"\n");
  process.kill(process.pid,"SIGKILL");
  throw Error("Forced termination did not occur");
 });
 throw Error("Expected crash point not reached");
}finally{host.close();}
