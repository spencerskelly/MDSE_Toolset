import {writeFileSync} from "node:fs";
import {openFilesystemIntegrityFixture} from "./integrity-service.mjs";
const f=JSON.parse(process.argv[2]),point=process.argv[3],h=openFilesystemIntegrityFixture(f);
const b=s=>s===null?null:Buffer.from(s);
try{
 await h.execute("Workbench",{id:"operation-1",actor:"synthetic-user",context:"Integrated filesystem crash",targets:[
  {path:"Parts/A.md",before:b("original"),after:b("replacement")},
  {path:"Parts/C.md",before:null,after:b("created")},
  {path:"Parts/B.md",before:b("delete me"),after:null}
 ]},p=>{if(p===point){writeFileSync(2,"CRASH-POINT:"+p+"\n");process.kill(process.pid,"SIGKILL");throw Error("Kill returned");}});
 if(point!=="none")throw Error("Requested interruption not reached");
}finally{h.close();}
