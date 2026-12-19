/* SVC-04/05: host-independent guarded write and recovery orchestration.
 * Host compareWrite must compare immediately before mutation. It need not be
 * atomic: capability limits are recorded in the durable prepared journal. */
export interface TxWrite<T> { path:string; before:T|null; after:T|null }
export interface TxMeta { id:string; actor:string; context:string; capability:string; at:string }
export interface TxReceipt { id:string; state:"completed"|"recovered"|"conflict"; attempted:string[]; verified:string[]; conflicts:string[]; error?:string }
export interface TxAdapter<T> {
 read(path:string):Promise<T|null>;
 equal(a:T,b:T):boolean;
 compareWrite(path:string,expected:T|null,next:T|null):Promise<void>;
 prepare(meta:TxMeta,writes:readonly TxWrite<T>[]):Promise<void>;
 finish(receipt:TxReceipt):Promise<void>;
 progress?(done:number,total:number):void|Promise<void>;
}
const txEqual=<T>(a:T|null,b:T|null,eq:(a:T,b:T)=>boolean):boolean=>a===null||b===null?a===b:eq(a,b);
const txError=(e:unknown):string=>e instanceof Error?e.message:String(e);
export function txValidate<T>(writes:readonly TxWrite<T>[]):void {
 const seen=new Set<string>();
 for(const w of writes){
  if(!w.path||w.path.startsWith("/")||w.path.includes("\\")||w.path.split("/").some(p=>!p||p==="."||p===".."||/[<>:"|?*\x00-\x1f]/.test(p)))throw Error("Unsafe transaction path: "+w.path);
  const key=w.path.normalize("NFC").toLowerCase();if(seen.has(key))throw Error("Duplicate transaction target: "+w.path);seen.add(key);
 }
}
export async function txRecover<T>(adapter:TxAdapter<T>,writes:readonly TxWrite<T>[]):Promise<string[]>{
 const conflicts:string[]=[];
 for(const w of [...writes].reverse()){
  try{
   const current=await adapter.read(w.path);
   if(txEqual(current,w.before,adapter.equal))continue;
   if(!txEqual(current,w.after,adapter.equal)){conflicts.push(w.path+": unexpected content preserved");continue;}
   await adapter.compareWrite(w.path,w.after,w.before);
   if(!txEqual(await adapter.read(w.path),w.before,adapter.equal))throw Error("Recovery readback failed");
  }catch(e){conflicts.push(w.path+": "+txError(e));}
 }
 return conflicts;
}
export type TxFailurePolicy="guarded-compensation"|"hold";
export async function txExecute<T>(adapter:TxAdapter<T>,meta:TxMeta,operations:readonly TxWrite<T>[],failurePolicy:TxFailurePolicy="guarded-compensation"):Promise<TxReceipt>{
 if(failurePolicy!=="guarded-compensation"&&failurePolicy!=="hold")throw Error("Unknown transaction failure policy");
 txValidate(operations);
 if(!meta.id||!meta.actor)throw Error("Transaction identity and actor required");
 const writes=operations.filter(w=>!txEqual(w.before,w.after,adapter.equal));
 for(const w of writes)if(!txEqual(await adapter.read(w.path),w.before,adapter.equal))throw Error("Stale transaction baseline: "+w.path);
 await adapter.prepare(meta,writes); // must be durable and verified before ANY source mutation
 const attempted:TxWrite<T>[]=[], verified:string[]=[];
 try{
  for(const w of writes){
   if(!txEqual(await adapter.read(w.path),w.before,adapter.equal))throw Error("Target changed during transaction: "+w.path);
   attempted.push(w);await adapter.compareWrite(w.path,w.before,w.after);
   if(!txEqual(await adapter.read(w.path),w.after,adapter.equal))throw Error("Readback failed: "+w.path);
   verified.push(w.path);await adapter.progress?.(verified.length,writes.length);
  }
  // An earlier target can change while later targets are being written.
  for(const w of writes)if(!txEqual(await adapter.read(w.path),w.after,adapter.equal))throw Error("Final transaction readback changed: "+w.path);
 }catch(e){
  // Hold mode deliberately leaves an unresolved prepared intent. A failed
  // write may have mutated its target before throwing; never compensate or
  // fabricate a terminal receipt. Review the retained pre/postimages.
  if(failurePolicy==="hold")throw Error("Transaction "+meta.id+" held; preserve prepared evidence: "+txError(e));
  const conflicts=await txRecover(adapter,attempted), receipt:TxReceipt={id:meta.id,state:conflicts.length?"conflict":"recovered",attempted:attempted.map(w=>w.path),verified,conflicts,error:txError(e)};
  try{await adapter.finish(receipt);}catch(j){throw Error("Transaction "+meta.id+" failed; recovery receipt unavailable: "+txError(j)+"; "+txError(e)+"; "+conflicts.join("; "));}
  throw Error("Transaction "+meta.id+" "+receipt.state+": "+txError(e)+(conflicts.length?"; "+conflicts.join("; "):""));
 }
 const receipt:TxReceipt={id:meta.id,state:"completed",attempted:attempted.map(w=>w.path),verified,conflicts:[]};
 // Source is verified. If recording completion fails, preserve it and surface
 // the prepared journal; never silently replay or roll back a verified commit.
 try{await adapter.finish(receipt);}catch(e){throw Error("Transaction "+meta.id+" source verified; completion receipt unavailable, review prepared journal: "+txError(e));}
 return receipt;
}
