import {writeFileSync} from "node:fs";
import {openFilesystemFixture} from "./filesystem-transaction.mjs";
const [root,mode]=process.argv.slice(2);
if(process.argv.length!==4||!["during-stage","before-rename","after-rename"].includes(mode))throw Error("Synthetic interruption required");
const host=openFilesystemFixture(root,{strategy:"staged"});
try{
 await host.execute(point=>{
  if(point===mode){writeFileSync(2,"CRASH-POINT:"+point+"\n");process.kill(process.pid,"SIGKILL");throw Error("Termination failed");}
 });
 throw Error("Expected interruption not reached");
}finally{host.close();}
