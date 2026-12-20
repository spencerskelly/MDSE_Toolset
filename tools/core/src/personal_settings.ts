/* Personal UI settings only. No shared publication, identity authority,
 * filesystem durability or distributed lock. Preserve the existing host
 * storage location and JSON format. */ 
export interface PersonalSettingsHost {
 read():Promise<unknown>;
 write(value:Record<string,unknown>):Promise<void>;
 verifyContext():Promise<void>;
}
const settingsLimit=1024*1024;
function settingsRecord(value:unknown):Record<string,unknown>|null {
 if(value===null||value===undefined)return null;
 if(typeof value!=="object"||Array.isArray(value))throw Error("Personal settings must be a JSON object");
 // Reject lossy or unsupported values; JSON object keys may be reordered by a host.
 const raw=JSON.stringify(value,(_key,v)=>{if(v===undefined||typeof v==="function"||typeof v==="symbol"||typeof v==="bigint"||(typeof v==="number"&&!Number.isFinite(v)))throw Error("Invalid personal settings JSON value");return v;});
 if(new TextEncoder().encode(raw).length>settingsLimit)throw Error("Personal settings exceed 1 MiB");
 const parsed=JSON.parse(raw);
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error("Personal settings must be a JSON object");
 return parsed;
}
function settingsCanonical(v:unknown):string {
 if(v===null||typeof v!=="object")return JSON.stringify(v);
 if(Array.isArray(v))return "["+v.map(settingsCanonical).join(",")+"]";
 const r=v as Record<string,unknown>;
 return "{"+Object.keys(r).sort().map(k=>JSON.stringify(k)+":"+settingsCanonical(r[k])).join(",")+"}";
}
export async function personalSettingsSession(host:PersonalSettingsHost){
 let expected=settingsRecord(await host.read()),held="",tail=Promise.resolve();
 const initial=settingsRecord(expected)??{};
 function save(value:unknown):Promise<void>{
  // Snapshot before queuing: callers commonly mutate the same settings object.
  let requested:Record<string,unknown>;
  try{const checked=settingsRecord(value);if(!checked)throw Error("Personal settings value missing");requested=checked;}catch(e){return Promise.reject(e);}
  const operation=tail.then(async()=>{
   if(held)throw Error("Personal settings held; restart and review: "+held);
   try{
    await host.verifyContext();
    const current=settingsRecord(await host.read());
    if(settingsCanonical(current)!==settingsCanonical(expected))throw Error("Personal settings changed since load or last verified save");
    // Keep unknown top-level fields from the loaded settings, including those
    // belonging to a newer plugin version. No implicit migration/deletion.
    const next=settingsRecord({...expected,...requested})!;
    if(settingsCanonical(next)===settingsCanonical(expected))return;
    await host.verifyContext();
    if(settingsCanonical(settingsRecord(await host.read()))!==settingsCanonical(expected))throw Error("Personal settings changed before save");
    await host.write(next);
    await host.verifyContext();
    if(settingsCanonical(settingsRecord(await host.read()))!==settingsCanonical(next))throw Error("Personal settings readback differs");
    expected=next;
   }catch(e){held=e instanceof Error?e.message:String(e);throw Error("Personal settings held; restart and review: "+held);}
  });
  tail=operation.catch(()=>{});
  return operation;
 }
 return {initial,save};
}
