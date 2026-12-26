/* Application-facing text-plan adapter. No Node or Obsidian dependency.
 * The host owns coordination, private evidence, and actual write capability.
 * A completed operation may be undone only through a new reviewed transaction. */
import {txExecute,txValidate} from "../../core/src/transaction.ts";
import type {TxAdapter,TxMeta,TxWrite} from "../../core/src/transaction.ts";
import {documentSafeRelative} from "../../core/src/document_identity.ts";
export interface TbTextPlan {summary:string;writes:readonly {path:string;before:string|null;after:string;remove?:boolean}[];problems:readonly string[]}
export function tbTransactionWrites(plan:TbTextPlan):TxWrite<string>[]{
 if(plan.problems.length||!plan.writes.length)throw Error(plan.problems[0]??"Nothing to write.");
 const writes=plan.writes.map(w=>{
  if(!documentSafeRelative(w.path)||!w.path.toLowerCase().endsWith(".md")||w.path.normalize("NFKC").toLowerCase().startsWith("_ops/transactions/")||w.path.normalize("NFKC").toLowerCase().startsWith("_ops/definitionhistory/")||!(w.before===null||typeof w.before==="string")||typeof w.after!=="string")throw Error("Invalid Testbench transaction target: "+w.path);
  return {path:w.path,before:w.before,after:w.remove?null:w.after};
 });
 txValidate(writes);
 if(new Set(writes.map(w=>w.path.normalize("NFKC").toLowerCase())).size!==writes.length)throw Error("Aliased Testbench transaction target");
 const changed=writes.filter(w=>w.before!==w.after);
 if(!changed.length)throw Error("Nothing to write.");
 return changed;
}
export async function tbExecuteTextTransaction(adapter:TxAdapter<string>,meta:TxMeta,writes:readonly TxWrite<string>[]){
 return txExecute(adapter,meta,writes,"hold");
}
export function tbUndoWrites(writes:readonly TxWrite<string>[]):TxWrite<string>[]{
 return [...writes].reverse().map(w=>({path:w.path,before:w.after,after:w.before}));
}
