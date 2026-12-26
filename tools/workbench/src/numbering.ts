/** Controlled, vault-local business number policy and allocation ledger.
 * The starting range is DRAFT and can be changed; issued numbers cannot be reused.
 */
/** Display/search alias derived from permanent UID, never a business PN or register entry. */
export function preliminaryPartReference(uid:string):string {
  return /^\d{17}[a-z-]{13}$/.test(uid) ? "PRE-"+uid : "";
}
export const NUMBER_POLICY_PATH = "_ops/Numbering/Policy.md";
export const NUMBER_REGISTER_PATH = "_ops/Numbering/Number Register.md";
export type NumberKind = "part" | "eco";
export type NumberStatus = "issued" | "reserved" | "voided";
export interface NumberEntry {
  kind: NumberKind; number: string; path: string; at: string; by: string;
  status: NumberStatus; reason?: string;
}
export interface NumberPolicy { partStart: string; partEnd: string; status: "draft" | "approved" }
export const DEFAULT_NUMBER_POLICY: NumberPolicy = { partStart: "42000000", partEnd: "99999999", status: "draft" };
const START = "<!-- MDSE_NUMBER_DATA_START -->";
const END = "<!-- MDSE_NUMBER_DATA_END -->";
function payload(text: string | undefined): unknown {
  if (!text) return null;
  const a=text.indexOf(START), b=text.indexOf(END);
  if (a<0 || b<=a) throw new Error("Numbering record has no readable data block.");
  return JSON.parse(text.slice(a+START.length,b).trim());
}
export function parseNumberPolicy(text: string | undefined): NumberPolicy {
  const p = (payload(text) ?? DEFAULT_NUMBER_POLICY) as NumberPolicy;
  if (!/^[1-9]\d{3,7}$/.test(p.partStart) || !/^[1-9]\d{3,7}$/.test(p.partEnd) ||
      p.partStart.length !== p.partEnd.length ||
      Number(p.partStart)>Number(p.partEnd) || !["draft","approved"].includes(p.status))
    throw new Error("Part-number policy must have equal-width 4–8-digit start/end and draft/approved status.");
  return p;
}
export function renderNumberPolicy(p: NumberPolicy): string {
  parseNumberPolicy(START+"\n"+JSON.stringify(p)+"\n"+END);
  return "# Part Number Policy\n\n" +
    (p.status==="draft" ? "**DRAFT: candidate range; ERP/PDM allocation approval pending.**" : "**Approved range**")+
    "\n\n"+START+"\n"+JSON.stringify(p,null,2)+"\n"+END+"\n";
}
export function parseNumberRegister(text: string | undefined): NumberEntry[] {
  const rows = payload(text) ?? [];
  if (!Array.isArray(rows)) throw new Error("Number register must contain an array.");
  const keys=new Set<string>();
  for (const e of rows as NumberEntry[]) {
    if (!["part","eco"].includes(e.kind) || !["issued","reserved","voided"].includes(e.status) ||
        !e.number || !e.path || !e.at || !e.by) throw new Error("Malformed number register entry.");
    const k=e.kind+":"+e.number.toUpperCase();
    if(keys.has(k)) throw new Error("Duplicate recorded allocation "+k);
    keys.add(k);
  }
  return rows as NumberEntry[];
}
export function renderNumberRegister(rows: NumberEntry[]): string {
  return "# Number Allocation Register\n\n" +
    "Immutable number history: undo marks an issued number VOIDED; never recycle it.\n\n"+
    START+"\n"+JSON.stringify(rows,null,2)+"\n"+END+"\n";
}
const prop = (s:string, key:string): string => {
  const fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(s)?.[1] ?? "";
  const line=fm.split(/\r?\n/).find(x=>x.startsWith(key+":"));
  return line ? line.slice(key.length+1).trim().replace(/^["']|["']$/g,"") : "";
};
export function newNumberIdentity(text:string): {kind:NumberKind;number:string}|null {
  if (prop(text,"type")==="Object" && prop(text,"subtype")==="part" && !prop(text,"revision") && !prop(text,"cl1")) {
    const n=prop(text,"partNumber"); if(n)return {kind:"part",number:n};
  }
  if (prop(text,"type")==="Info" && prop(text,"subtype")==="change") {
    const n=prop(text,"ecoNumber");if(n)return {kind:"eco",number:n.toUpperCase()};
  }
  return null;
}
export function usedNumbers(files:ReadonlyMap<string,string>,kind:NumberKind):Set<string> {
  const used=new Set<string>();
  for (const e of parseNumberRegister(files.get(NUMBER_REGISTER_PATH))) if(e.kind===kind) used.add(e.number.toUpperCase());
  for(const [path,s] of files) {
    const v=newNumberIdentity(s);
    if(v?.kind===kind)used.add(v.number.toUpperCase());
    if(kind==="part") {
      const part=/^partNumber:\s*["']?([A-Za-z0-9._-]+)["']?\s*$/m.exec(s)?.[1];
      if(part)used.add(part.toUpperCase());
      const stem=path.split("/").pop()?.replace(/\.md$/i,"");
      if(stem && /^\d{4,8}$/.test(stem))used.add(stem);
    } else {
      const eco=/^ecoNumber:\s*["']?(ECO-\d{6}(?:-\d{2,})?)/im.exec(s)?.[1];
      if(eco)used.add(eco.toUpperCase());
      const stem=path.split("/").pop()?.replace(/\.md$/i,"")??"";
      if(/^ECO-\d{6}(?:-\d{2,})?$/i.test(stem)) used.add(stem.toUpperCase());
    }
  }
  return used;
}
export function nextPartNumberFromFiles(files:ReadonlyMap<string,string>):string {
  const p=parseNumberPolicy(files.get(NUMBER_POLICY_PATH));
  const start=Number(p.partStart),end=Number(p.partEnd);
  let high=start-1;
  for(const s of usedNumbers(files,"part"))if(/^\d+$/.test(s)) {
    const n=Number(s);if(n>=start && n<=end)high=Math.max(high,n);
  }
  if(high===end)throw new Error("The configured part-number range is exhausted.");
  return String(high+1).padStart(p.partStart.length,"0");
}
/** Interactive PN issue must be exactly consecutive against freshly read local inventory.
 * Import of already-existing external identities is a different governed route. */
export function assertSequentialPartIssues(files:ReadonlyMap<string,string>,writes:ReadonlyArray<{before:string|null;after:string}>):void {
  const fresh=writes.map(w=>({prior:w.before===null?null:newNumberIdentity(w.before),next:newNumberIdentity(w.after)})).filter(x=>!x.prior&&x.next?.kind==="part");
  if(!fresh.length)return;
  const policy=parseNumberPolicy(files.get(NUMBER_POLICY_PATH));
  if(policy.status!=="approved")throw Error("Part-number policy remains Draft.");
  let next=Number(nextPartNumberFromFiles(files));
  for(const x of fresh){
    if(next>Number(policy.partEnd)||x.next!.number!==String(next).padStart(policy.partStart.length,"0"))throw Error("The next available PN changed or is not consecutive. Refresh the authoritative checkout and preview again.");
    next++;
  }
}
export function ecoOpeningDateCode(date:Date):string {
  return "ECO-"+String(date.getFullYear()%100).padStart(2,"0")+
    String(date.getMonth()+1).padStart(2,"0")+String(date.getDate()).padStart(2,"0");
}
export function nextEcoNumberFromFiles(files:ReadonlyMap<string,string>,date:Date):string {
  const base=ecoOpeningDateCode(date),used=usedNumbers(files,"eco");
  if(!used.has(base))return base;
  for(let i=2;i<10000;i++) {
    const next=base+"-"+String(i).padStart(2,"0");
    if(!used.has(next))return next;
  }
  throw new Error("The daily ECO number range is exhausted.");
}
export function withNumberRegister(files:ReadonlyMap<string,string>,
  writes:Array<{path:string;before:string|null;after:string}>,by:string,now:Date
):Array<{path:string;before:string|null;after:string}> {
  const entries=parseNumberRegister(files.get(NUMBER_REGISTER_PATH));
  const keys=new Set(entries.map(e=>e.kind+":"+e.number.toUpperCase()));
  const add:NumberEntry[]=[];
  for(const w of writes) {
    const prior=w.before===null ? null : newNumberIdentity(w.before);
    const v=newNumberIdentity(w.after);
    if(prior && (!v || prior.kind!==v.kind || prior.number.toUpperCase()!==v.number.toUpperCase()))
      throw new Error("Existing controlled identity cannot be changed or deleted through a generic edit; create a reviewed replacement.");
    if(!v || prior)continue;
    if(v.kind==="part" && parseNumberPolicy(files.get(NUMBER_POLICY_PATH)).status!=="approved")
      throw new Error("Part-number range is still DRAFT. Do not issue final part numbers before ERP/PDM range approval.");
    const k=v.kind+":"+v.number.toUpperCase();
    if(keys.has(k) || usedNumbers(files,v.kind).has(v.number.toUpperCase()))
      throw new Error("Identifier already issued, reserved, or present in vault: "+v.number);
    for(const [otherPath,other] of files) {
      if(otherPath===w.path || otherPath===NUMBER_REGISTER_PATH)continue;
      const existing=newNumberIdentity(other);
      if(existing?.kind===v.kind && existing.number.toUpperCase()===v.number.toUpperCase())
        throw new Error("Identifier already assigned in "+otherPath);
    }
    keys.add(k);
    add.push({...v,path:w.path,at:now.toISOString(),by,status:"issued"});
  }
  if(!add.length)return writes;
  return [...writes,{path:NUMBER_REGISTER_PATH,before:files.get(NUMBER_REGISTER_PATH)??null,
    after:renderNumberRegister([...entries,...add])}];
}
export function voidNumbers(text:string,createdPaths:Set<string>):string {
  const rows=parseNumberRegister(text);
  return renderNumberRegister(rows.map(e=>createdPaths.has(e.path) && e.status==="issued"
    ? {...e,status:"voided" as const,reason:"creation undone; identifier remains consumed"}:e));
}

export interface NumberAuditFinding {
  kind:NumberKind; number:string; path:string; issue:"unregistered"|"missing-note"|"duplicate-master";
}
/** Read-only cross-check between imported/current master notes and the allocation journal.
 * Legacy/imported numbers are not backfilled automatically; they remain review candidates. */
export function auditNumbers(files:ReadonlyMap<string,string>):NumberAuditFinding[] {
  const records=parseNumberRegister(files.get(NUMBER_REGISTER_PATH));
  const registered=new Set(records.map(e=>e.kind+":"+e.number.toUpperCase()));
  const allocated=new Map<string,string[]>();
  for(const [path,body] of files) {
    const id=newNumberIdentity(body);if(!id)continue;
    const key=id.kind+":"+id.number.toUpperCase();
    const found=allocated.get(key)??[];
    found.push(path);allocated.set(key,found);
  }
  const issues:NumberAuditFinding[]=[];
  for(const [key,paths] of allocated) {
    const split=key.indexOf(":"),kind=key.slice(0,split) as NumberKind,number=key.slice(split+1);
    for(const path of paths) {
      if(!registered.has(key))issues.push({kind,number,path,issue:"unregistered"});
      if(paths.length>1)issues.push({kind,number,path,issue:"duplicate-master"});
    }
  }
  for(const entry of records) {
    if(entry.status!=="issued")continue;
    const id=newNumberIdentity(files.get(entry.path)??"");
    if(!id || id.kind!==entry.kind || id.number.toUpperCase()!==entry.number.toUpperCase())
      issues.push({kind:entry.kind,number:entry.number,path:entry.path,issue:"missing-note"});
  }
  return issues;
}
