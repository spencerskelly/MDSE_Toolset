#!/usr/bin/env node
// Real browser check on the actual file:// distributable, with synthetic data only.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {spawn} from "node:child_process";
import {createHash} from "node:crypto";
const chrome=process.env.CHROME_BIN||"google-chrome";
const profile=await fs.mkdtemp(path.join(os.tmpdir(),"mdse-importer-smoke-"));
const browser=spawn(chrome,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--no-first-run","--no-default-browser-check","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","inherit"]});
let socket,spawnError;browser.on("error",e=>{spawnError=e;});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=20000){
 const end=Date.now()+ms;let last;
 while(Date.now()<end){if(spawnError)throw spawnError;if(browser.exitCode!==null)throw Error("Chrome exited: "+browser.exitCode);try{const v=await fn();if(v)return v;}catch(e){last=e;}await sleep(100);}
 throw Error(label+" timed out"+(last?": "+last.message:""));
}
try{
 const port=await until(async()=>Number((await fs.readFile(path.join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]),"Chrome debugging port");
 const tabs=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),tab=tabs.find(t=>t.type==="page");
 if(!tab)throw Error("Chrome page unavailable");
 socket=new WebSocket(tab.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
 let seq=0;const pending=new Map(),exceptions=[];
 socket.addEventListener("message",e=>{const m=JSON.parse(e.data);if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);if(m.id&&pending.has(m.id)){const f=pending.get(m.id);pending.delete(m.id);clearTimeout(f.timer);m.error?f.reject(Error(m.error.message)):f.resolve(m.result);}});
 function cdp(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+" timed out"));},30000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});}
 async function evaluate(expression){const r=await cdp("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;}
 await cdp("Runtime.enable");await cdp("Page.enable");
 const file=path.resolve("tools/importer/dist/mdse_importer.html");
 await cdp("Page.navigate",{url:pathToFileURL(file).href});
 await until(()=>evaluate("document.readyState === 'complete' && !!document.getElementById('whoName')"),"Importer document");
 const boot=await evaluate("({dialog:document.getElementById('whoDlg').open, scripts:document.scripts.length, ready:typeof refreshButtons==='function' && typeof BASEVAULT==='object', leaked:document.body.innerText.includes('function openPairSession')})");
 if(!boot.dialog||!boot.ready||boot.leaked)throw Error("Importer startup failed: "+JSON.stringify(boot)+"; "+exceptions.join("; "));
 // Verify the embedded Testbench bytes, rather than just checking the tag escape.
 const expected=createHash("sha256").update(await fs.readFile("tools/testbench/dist/plugin/main.js")).digest("hex");
 const actual=await evaluate("(async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(BASEVAULT['.obsidian/plugins/mdse-testbench/main.js']))),x=>x.toString(16).padStart(2,'0')).join(''))()");
 if(actual!==expected)throw Error("Embedded Testbench plugin differs from original");
 await evaluate("(()=>{const n=document.getElementById('whoName');n.value='Pilot Engineer';n.dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('whoSave').click();const d=new DataTransfer();d.items.add(new File(['Parent Part Number,Child Part Number,Linenumber,Amount,Unit\\nPILOT-100,PILOT-101,10,1,EA\\n'],'pilot.csv',{type:'text/csv'}));const input=document.getElementById('bomFile');input.files=d.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
 await until(()=>evaluate("!document.getElementById('genNew').disabled && document.getElementById('bomStatus').textContent.startsWith('pilot.csv · ')"),"Synthetic BOM recognized");
 // The real browser executes the generated UI. Mock directory handles only; no real
 // engineering data, OS folder permission or write durability is simulated as passing.
 const assert=(condition,message)=>{if(!condition)throw Error(message);};
 assert(await evaluate("document.getElementById('cDst').compareDocumentPosition(document.getElementById('cSrc')) & Node.DOCUMENT_POSITION_FOLLOWING"),"Vault must appear before sources");
 await evaluate(String.raw`(()=>{const mk=(name,uid)=>({name,kind:"directory",queryPermission:async()=>"granted",entries:async function*(){},getDirectoryHandle:async()=>{throw new DOMException("missing","NotFoundError")},getFileHandle:async p=>{if(p!==".vault.yaml")throw new DOMException("missing","NotFoundError");return {getFile:async()=>new File(["vault_uid: "+uid+"\\n"],p)}}});window.__pilotA=mk("Pilot A","20261208100000000pilot--------");window.__pilotB=mk("Pilot B","20261208100000001pilot--------");window.showDirectoryPicker=async()=>window.__pilotA;document.getElementById("pick").click();return true;})()`);
 await until(()=>evaluate("!operationBusy&&vaultReady&&vaultHandle===window.__pilotA"),"Working vault selected");
 assert(await evaluate("document.getElementById('genNew').disabled && !document.getElementById('bomScan').disabled && !document.getElementById('toolUpd').checked"),"Existing vault gates / optional maintenance");
 await evaluate("document.getElementById('taskMaintenance').click()");
 assert(await evaluate("!document.getElementById('cMaintenance').hidden&&document.getElementById('cSrc').hidden"),"Maintenance task");
 await evaluate("document.getElementById('taskImport').click();bomScanned={packageRoot:vaultHandle,packageBom:bom,packageSales:sales,actor:person.code,items:[{id:'a',kind:'add'}],decisions:new Map([['a','approve']])};pendingUpdate={root:vaultHandle};refreshButtons();true");
 assert(await evaluate("!document.getElementById('bomApply').disabled"),"Seeded old review is enabled before source switch");
 await evaluate("(()=>{const d=new DataTransfer();d.items.add(new File(['Parent Part Number,Child Part Number,Linenumber,Amount,Unit\\nPILOT-200,PILOT-201,10,1,EA\\n'],'second.csv'));const el=document.getElementById('bomFile');el.files=d.files;el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()");
 await until(()=>evaluate("!operationBusy&&bom?.file.name==='second.csv'"),"Second BOM selected");
 assert(await evaluate("vaultHandle===window.__pilotA&&bomScanned===null&&pendingUpdate===null&&document.getElementById('bomApply').disabled&&document.getElementById('bomPackage').disabled&&document.getElementById('bomObservations').disabled"),"New BOM retains vault and invalidates stale decisions");
 await evaluate("window.showDirectoryPicker=async()=>window.__pilotB;document.getElementById('pickRead').click();true");
 await until(()=>evaluate("!operationBusy&&vaultHandle===window.__pilotB&&vaultReady"),"Read-only vault selected");
 assert(await evaluate("vaultMode==='read'&&document.getElementById('genAdd').disabled&&document.getElementById('bomApply').disabled&&!document.getElementById('checkNow').disabled"),"Read-only cannot inherit prior write authority");
 await evaluate("document.getElementById('clearVault').click();true");
 await until(()=>evaluate("!operationBusy&&vaultMode==='zip'"),"Explicit ZIP reset");
 assert(await evaluate("vaultHandle===null&&!document.getElementById('genNew').disabled&&document.getElementById('bomScan').disabled"),"ZIP mode reset");
 console.log("Vault-first browser smoke PASS: layout, task switching, second BOM retains target, stale decisions cleared, read-only and ZIP gates");

 assert(await evaluate("document.getElementById('collab').options.length===1&&document.getElementById('collab').value==='git'"),"Only Git offered for new vaults");
 // Synthetic in-memory FSA tree for legacy GUI registration/recovery (D-0203, D-0213).
 await evaluate(String.raw`(()=>{
  const files=new Map([[".vault.yaml","vault_uid: 20261209000000000pilot--------\nauthor: engineerpilot\nmdse_release: "+RELEASE+"\ncollaboration: sharepoint\n"]]),dirs=new Set(["","99_System","99_System/04_People"]);
  const join=(a,b)=>a?a+"/"+b:b,missing=()=>new DOMException("missing","NotFoundError");
  const dir=p=>({name:p||"SharePoint fixture",kind:"directory",queryPermission:async()=>"granted",
   entries:async function*(){for(const k of dirs)if(k!==p&&k.startsWith(p?p+"/":"")&&!k.slice(p?p.length+1:0).includes("/"))yield [k.split("/").at(-1),dir(k)];for(const k of files.keys())if(k.startsWith(p?p+"/":"")&&!k.slice(p?p.length+1:0).includes("/"))yield [k.split("/").at(-1),file(k)];},
   getDirectoryHandle:async(n,o)=>{const k=join(p,n);if(files.has(k))throw new DOMException("file","TypeMismatchError");if(!dirs.has(k)){if(!o?.create)throw missing();dirs.add(k);}return dir(k);},
   getFileHandle:async(n,o)=>{const k=join(p,n);if(dirs.has(k))throw new DOMException("directory","TypeMismatchError");if(!files.has(k)){if(!o?.create)throw missing();files.set(k,"");}return file(k);}
  });
  const file=k=>({kind:"file",getFile:async()=>new File([files.get(k)],k.split("/").at(-1)),createWritable:async()=>{let text="";return {write:async t=>{text=t},close:async()=>files.set(k,text)}}});
  window.__userFiles=files;window.showDirectoryPicker=async()=>dir("");document.getElementById("pick").click();return true;
 })()`);
 // an unregistered author is held at selection: registration comes first
 await until(()=>evaluate("!operationBusy&&!document.getElementById('usersPanel').hidden"),"SharePoint fixture selected; Users shown");
 await evaluate("document.getElementById('usersName').value='Pilot Engineer';document.getElementById('usersReview').click()");
 await until(()=>evaluate("!operationBusy&&userPlan?.plan.kind==='create'"),"New person preview");
 await evaluate("document.getElementById('usersConfirm').checked=true;document.getElementById('usersApply').click()");
 await until(()=>evaluate("!operationBusy&&vaultReady&&__userFiles.has('99_System/04_People/Pilot Engineer.md')"),"Registered author and restored importer readiness");
 assert(await evaluate("person.code==='engineerpilot'&&__userFiles.get('.vault.yaml').includes('author: engineerpilot')"),"Correct author with unchanged legacy author");
 await evaluate("document.getElementById('usersName').value='Another User';document.getElementById('usersReview').click()");
 await until(()=>evaluate("!operationBusy&&userPlan?.plan.kind==='create'"),"Second user review");
 await evaluate("document.getElementById('usersRegisterOnly').checked=true;document.getElementById('usersConfirm').checked=true;document.getElementById('usersApply').click()");
 await until(()=>evaluate("!operationBusy&&vaultReady&&__userFiles.has('99_System/04_People/Another User.md')"),"Register only");
 assert(await evaluate("person.name==='Pilot Engineer'"),"Registration did not switch active author");
 console.log("SharePoint Users browser smoke PASS: unregistered author held, registration, register-only preserves actor");
 // Historical pilot reliability: malformed note bytes must hold scanning, not become U+FFFD.
 await evaluate("(()=>{__userFiles.set('corrupt.md',new Uint8Array([0xc3,0x28]));return true;})()");
 const held=await evaluate("(async()=>{try{await rescanVault();return false;}catch(e){return !vaultReady&&String(e.message).includes('corrupt.md');}})()");
 assert(held,"Malformed Markdown holds scan with its original path");
 await evaluate("__userFiles.delete('corrupt.md');rescanVault()");
 assert(await evaluate("vaultReady"),"Clean rescan restores readiness");
 // Verify separate post-write failure/stage/paused states without mutating a real vault.
 const post=await evaluate("(async()=>{const check=runImportCheck,settle=settleRun,stage=document.getElementById('stageOnly'),prior=stage.checked,pipeline=lastPipeline;let calls=0;try{runImportCheck=async()=>{calls++;throw Error('synthetic check error')};settleRun=async()=>{throw Error('must not settle')};const el=document.getElementById('bomUpdStatus');el.textContent='Verified writes';stage.checked=true;await postWriteCheck({},'bomUpdStatus');stage.checked=false;lastPipeline={failed:['x']};await postWriteCheck({},'bomUpdStatus');if(calls!==0)return false;lastPipeline=null;const result=await postWriteCheck({},'bomUpdStatus');return !result&&calls===1&&el.textContent.includes('Verified writes')&&el.textContent.includes('Post-write reconciliation did not complete');}finally{runImportCheck=check;settleRun=settle;stage.checked=prior;lastPipeline=pipeline;}})()");
 assert(post,"Staged/paused runs skip reconciliation; failed reconciliation preserves verified-write outcome");
 console.log("Legacy reliability smoke PASS: malformed UTF-8 held, staging/paused checks skipped, post-write failure distinguished");
 if(exceptions.length)throw Error("Browser JavaScript exceptions: "+exceptions.join("; "));
 console.log("Importer browser smoke PASS: author registration, synthetic BOM recognition, ZIP enabled, no leaked source, exact embedded Testbench SHA-256");
}finally{socket?.close();browser.kill();await sleep(300);await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
