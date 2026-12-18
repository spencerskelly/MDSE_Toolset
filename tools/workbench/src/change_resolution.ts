/* Change resolution (WKB-084, D-0193, D-0194, D-0195, D-0198, D-0199). Review items come from import records
 * (schema-3 receipts). An item is open while its marker is on the note: a bullet in the import's flagConflict
 * callout (BOM) or a "Source differs: <field>" callout (EA). Two views over the same items: note by note and
 * change type, each filterable by import and status. Resolving writes the note through the Workbench
 * transaction and records who resolved it in the resolver's review-observation file. */
import {validateImportReceipt} from "../../core/src/import_receipt.ts";
import type {ImportReceipt,ReceiptEntry} from "../../core/src/import_receipt.ts";
import {reviewBulletOpen,reviewBulletLine} from "../../importer/src/bom_review.ts";
import {bomOwnsOf} from "../../core/src/bom_own.ts";
export type ResolutionChoice="keep"|"accept"|"enter";
export interface ChangeItem {
 key:string;importId:string;importAt:string;source:string;path:string;uid:string|null;field:string;group:string;
 previous:string|null;imported:string|null;previousSource:string|null;at:string|null;detail:string;
 open:boolean;resolution:{choice:string;author:string;at:string;comment:string}|null;
}
export interface ResolutionRecord {kind:"import-resolution";key:string;choice:ResolutionChoice;value:string|null;comment:string}
export interface CrFilter {view:"note"|"type";importId:string;status:"open"|"resolved"|"all"}
const crEaField=/^[a-z][\w-]*$/;
/** EA review items use YAML keys (and "sysml"); BOM items use upper-case categories. */
const crIsEa=(field:string)=>crEaField.test(field);
export function crGroup(field:string):string{return crIsEa(field)?"EA "+field:field.split(" ")[0]!;}
export function crKey(importId:string,e:{path:string;field:string;imported:string|null}):string{return JSON.stringify([importId,e.path,e.field,e.imported??""]);}
/** Whether the item's marker is still on the note. */
export function crMarkerOpen(note:string,e:{field:string;previous:string|null;imported:string|null}):boolean{
 // since 0.20.88 EA conflicts are bullets in one callout per import, like BOM; the older one-callout-per-field form is still read
 if(reviewBulletOpen(note,{path:"",field:e.field,previous:e.previous,imported:e.imported,previousSource:null,detail:""}))return true;
 return crIsEa(e.field)&&(note.includes("> [!flagConflict] Source differs: "+e.field+"\n")||note.endsWith("> [!flagConflict] Source differs: "+e.field));
}
/** All review items of all valid schema-3 records, with status from the notes and resolution records. */
export function loadChangeItems(receipts:ReadonlyArray<{path:string;text:string}>,notes:ReadonlyMap<string,string>,resolutions:ReadonlyArray<{text:string;author:string;at:string}>):{items:ChangeItem[];issues:string[]}{
 const issues:string[]=[],items:ChangeItem[]=[],resolved=new Map<string,{choice:string;author:string;at:string;comment:string}>();
 for(const r of resolutions){try{const v=JSON.parse(r.text);if(v?.kind==="import-resolution"&&typeof v.key==="string"){const prev=resolved.get(v.key);if(!prev||prev.at<r.at)resolved.set(v.key,{choice:String(v.choice),author:r.author,at:r.at,comment:String(v.comment??"")});}}catch{/* other observation kinds */}}
 for(const rec of receipts){
  let r:ImportReceipt;
  try{r=validateImportReceipt(rec.text);}catch(e){issues.push(rec.path+": "+(e instanceof Error?e.message:String(e)));continue;}
  const source=r.sources.map(s=>s.name).join(", ");
  for(const e of r.entries as ReceiptEntry[]){
   if(e.action!=="review")continue;
   const note=notes.get(e.path),key=crKey(r.importId,e);
   items.push({key,importId:r.importId,importAt:r.at,source,path:e.path,uid:e.uid,field:e.field,group:crGroup(e.field),previous:e.previous,imported:e.imported,previousSource:e.previousSource,at:e.at,detail:e.detail,
    open:note!==undefined&&crMarkerOpen(note,e),resolution:resolved.get(key)??null});
  }
 }
 items.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:a.importAt<b.importAt?-1:a.importAt>b.importAt?1:a.field<b.field?-1:a.field>b.field?1:0);
 return {items,issues};
}
export function filterChangeItems(items:readonly ChangeItem[],f:CrFilter):ChangeItem[]{
 return items.filter(i=>(f.importId==="all"||i.importId===f.importId)&&(f.status==="all"||(f.status==="open")===i.open));
}
/** Groups for the two views; groups and items keep a stable order. */
export function groupChangeItems(items:readonly ChangeItem[],view:"note"|"type"):Array<{key:string;label:string;items:ChangeItem[]}>{
 const m=new Map<string,ChangeItem[]>();
 for(const i of items){const k=view==="note"?i.path:i.group;(m.get(k)??m.set(k,[]).get(k)!).push(i);}
 return [...m].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,list])=>({key,label:view==="note"?key.split("/").pop()!.replace(/\.md$/i,""):key,items:list}));
}
/** Earlier imported values of the same field on the same note (newest first), from other records. */
export function earlierValues(items:readonly ChangeItem[],item:ChangeItem):ChangeItem[]{
 return items.filter(i=>i!==item&&i.path===item.path&&i.field===item.field).sort((a,b)=>a.importAt<b.importAt?1:-1);
}
/** D-0195 as changed by D-0199: bulk Accept only when every open item's existing value came unchanged from an earlier import. */
export function bulkAcceptAllowed(group:readonly ChangeItem[]):boolean{
 const open=group.filter(i=>i.open);
 return open.length>0&&open.every(i=>i.previousSource==="earlier-import"&&crAutoKind(i.field,i.previous)==="yaml");
}
const crYamlKey=(field:string):string|null=>field==="DESCRIPTION"?"description":crIsEa(field)&&field!=="sysml"?field:null;
/** How a value can be applied automatically, or null when it must be edited by hand. */
export function crAutoKind(field:string,previous:string|null):"yaml"|"text"|null{
 if(crYamlKey(field))return "yaml";
 // Assembly structure changes require scoped engineering edits; a receipt is not proof of complete source scope.
 if(previous&&field==="sysml")return "text";
 return null;
}
const crScalar=(v:string)=>/^[\w .,/()+%-]*$/.test(v)&&v.trim()===v&&v!==""&&!/^[-?]|^\d/.test(v)?v:JSON.stringify(v);
const crUnquote=(v:string)=>{const t=v.trim();if(t.startsWith("\"")){try{return String(JSON.parse(t));}catch{return t;}}if(t.startsWith("'")&&t.endsWith("'"))return t.slice(1,-1).replace(/''/g,"'");return t;};
/** Removes the item's marker; a BOM callout without bullets is removed whole, otherwise its count is updated. */
export function removeMarker(note:string,item:{field:string;previous:string|null;imported:string|null}):string{
 const lines=note.split("\n"),bulletAt=reviewBulletLine(lines,{path:"",field:item.field,previous:item.previous,imported:item.imported,previousSource:null,detail:""});
 if(bulletAt<0&&crIsEa(item.field)){
  const at=lines.findIndex(l=>l==="> [!flagConflict] Source differs: "+item.field);if(at<0)return note;
  let end=at+1;while(end<lines.length&&lines[end]!.startsWith(">"))end++;
  lines.splice(at,end-at);
 }else{
  const at=bulletAt;if(at<0)return note;
  lines.splice(at,1);
  let head=at-1;while(head>=0&&!/^> \[!flagConflict\] Import IMP-/.test(lines[head]!)&&lines[head]!.startsWith(">"))head--;
  if(head>=0&&/^> \[!flagConflict\] Import IMP-/.test(lines[head]!)){
   let end=head+1;while(end<lines.length&&lines[end]!.startsWith(">"))end++;
   const left=lines.slice(head+1,end).filter(l=>l.startsWith("> - ")).length;
   if(left)lines[head]=lines[head]!.replace(/: \d+ value\(s\) to review$/,": "+left+" value(s) to review");
   else lines.splice(head,end-head);
  }
 }
 return lines.join("\n").replace(/\n{5,}/g,"\n\n\n\n");
}
/** The note after resolving one item. Throws when a value cannot be placed exactly; the note is then edited by hand. */
export function planResolution(note:string,item:{field:string;previous:string|null;imported:string|null},choice:ResolutionChoice,value?:string):string{
 if(choice==="keep")return removeMarker(note,item);
 if (/^LINE_(CHANGED|REMOVED)\b/.test(item.field)) throw Error("BOM structure requires a reviewed engineering edit; automatic resolution is disabled until source scope and member targeting are qualified");
 if(item.field==="DESCRIPTION"&&!bomOwnsOf(note).has("facts"))throw Error("BOM facts are model-owned or ownership is invalid; use a reviewed engineering edit");
 const kind=crAutoKind(item.field,item.previous),key=crYamlKey(item.field);
 // accepting a removed assembly line removes its text
 const next=choice==="accept"?(item.imported===null&&kind==="text"?"":item.imported):value;
 if(next===null||next===undefined)throw Error("No value to apply");
 let text=note;
 if(kind==="yaml"&&key){
  const end=text.indexOf("\n---",4);if(!text.startsWith("---\n")||end<0)throw Error("The note has no YAML header");
  const head=text.slice(0,end),re=new RegExp("^"+key.replace(/[-]/g,"\\-")+":[ \\t]*(.*)$","m"),m=re.exec(head);
  if(!m)throw Error("The note has no "+key+" field; edit it by hand, then choose Keep existing");
  if((item.previous??"")!==""&&crUnquote(m[1]!)!==item.previous)throw Error("The "+key+" field no longer holds the previous value; edit it by hand, then choose Keep existing");
  text=head.replace(re,key+": "+crScalar(next))+text.slice(end);
 }else if(kind==="text"&&item.previous){
  const first=text.indexOf(item.previous);
  if(first<0||text.indexOf(item.previous,first+1)>=0)throw Error("The previous text is not in the note exactly once; edit it by hand, then choose Keep existing");
  text=text.slice(0,first)+next+text.slice(first+item.previous.length);
 }else throw Error("This change cannot be applied automatically; edit the note by hand, then choose Keep existing");
 return removeMarker(text,item);
}
export function resolutionRecord(item:ChangeItem,choice:ResolutionChoice,value:string|null,comment:string):ResolutionRecord{
 return {kind:"import-resolution",key:item.key,choice,value,comment};
}
export interface ChangeResolutionHost {
 load():Promise<{items:ChangeItem[];issues:string[]}>;
 openNote(path:string):void;
 resolve(item:ChangeItem,choice:ResolutionChoice,value:string|null,comment:string):Promise<string>;
 loadState():Partial<CrFilter&{selected:string}>;
 saveState(state:CrFilter&{selected:string}):void;
}
/** The panel: filters, list, the selected item with its resolution selector, Next and Previous. */
export function mountChangeResolution(root:HTMLElement,host:ChangeResolutionHost):{destroy():void}{
 const doc=root.ownerDocument,saved=host.loadState();
 const state:CrFilter&{selected:string}={view:saved.view==="type"?"type":"note",importId:saved.importId??"all",status:saved.status==="resolved"||saved.status==="all"?saved.status:"open",selected:saved.selected??""};
 let all:ChangeItem[]=[],issues:string[]=[],busy=false,alive=true;
 const el=(tag:string,text="",parent?:HTMLElement)=>{const e=doc.createElement(tag);if(text)e.textContent=text;parent?.appendChild(e);return e;};
 const button=(label:string,parent:HTMLElement,fn:()=>void)=>{const b=el("button",label,parent) as HTMLButtonElement;b.onclick=fn;return b;};
 root.replaceChildren();
 el("h3","Change resolution",root);
 el("p","Review items from imports (D-0199): the import did not change these values. Choose what the note keeps.",root).className="mdse-muted";
 const bar=el("div","",root);bar.style.display="flex";bar.style.flexWrap="wrap";bar.style.gap="6px";bar.style.alignItems="center";
 const viewSel=el("select","",bar) as HTMLSelectElement;viewSel.setAttribute("aria-label","View");
 for(const [v,l] of [["note","Note by note"],["type","By change type"]] as const){const o=el("option",l,viewSel) as HTMLOptionElement;o.value=v;}
 const importSel=el("select","",bar) as HTMLSelectElement;importSel.setAttribute("aria-label","Import");
 const statusSel=el("select","",bar) as HTMLSelectElement;statusSel.setAttribute("aria-label","Status");
 for(const [v,l] of [["open","Open"],["resolved","Resolved"],["all","All"]] as const){const o=el("option",l,statusSel) as HTMLOptionElement;o.value=v;}
 button("Refresh",bar,()=>void reload());
 const status=el("p","",root);status.setAttribute("role","status");
 const list=el("div","",root);list.style.maxHeight="40vh";list.style.overflow="auto";list.style.borderBottom="1px solid var(--background-modifier-border)";
 const detail=el("div","",root);detail.style.paddingTop="8px";
 const visible=()=>filterChangeItems(all,state),groups=()=>groupChangeItems(visible(),state.view);
 const flat=()=>groups().flatMap(g=>g.items);
 const save=()=>host.saveState({...state});
 function select(key:string,open=true){
  state.selected=key;save();renderList();renderDetail();
  const item=all.find(i=>i.key===key);if(item&&open)host.openNote(item.path);
 }
 function step(dir:1|-1){
  // note view: next note; type view: next change type; within the current group items are listed in the panel
  const gs=groups();if(!gs.length)return;
  const cur=gs.findIndex(g=>g.items.some(i=>i.key===state.selected));
  const next=gs[cur<0?0:Math.min(gs.length-1,Math.max(0,cur+dir))]!;
  select(next.items[0]!.key);
 }
 function renderFilters(){
  viewSel.value=state.view;statusSel.value=state.status;
  importSel.replaceChildren();const ids=[...new Map(all.map(i=>[i.importId,i])).values()].sort((a,b)=>a.importAt<b.importAt?1:-1);
  const any=el("option","All imports",importSel) as HTMLOptionElement;any.value="all";
  for(const i of ids){const o=el("option",i.importId+" · "+i.source,importSel) as HTMLOptionElement;o.value=i.importId;}
  if(state.importId!=="all"&&!ids.some(i=>i.importId===state.importId))state.importId="all";
  importSel.value=state.importId;
 }
 function renderList(){
  list.replaceChildren();
  const gs=groups(),v=visible();
  status.textContent=v.length+" item(s) · "+gs.length+(state.view==="note"?" note(s)":" change type(s)")+(issues.length?" · "+issues.length+" record(s) unreadable":"");
  if(!gs.length){el("p",state.status==="open"?"Nothing open to review.":"No items.",list);return;}
  for(const g of gs){
   const box=el("div","",list);box.style.margin="4px 0";
   const head=el("div","",box);head.style.display="flex";head.style.gap="6px";head.style.alignItems="center";
   el("b",g.label+" · "+g.items.length,head);
   if(state.view==="type"&&bulkAcceptAllowed(g.items)){
    button("Accept imported for all "+g.items.filter(i=>i.open).length,head,()=>void bulk(g.items));
   }
   for(const i of g.items){
    const row=el("div","",box) as HTMLDivElement;row.tabIndex=0;row.style.cursor="pointer";row.style.padding="2px 6px";
    row.textContent=(state.view==="note"?i.field:i.path.split("/").pop()!.replace(/\.md$/i,""))+" · "+(i.open?"open":"resolved")+(i.resolution?" ("+i.resolution.choice+" by "+i.resolution.author+")":"");
    if(i.key===state.selected){row.style.background="var(--background-modifier-hover)";row.setAttribute("aria-current","true");}
    row.onclick=()=>select(i.key);row.onkeydown=(e:KeyboardEvent)=>{if(e.key==="Enter")select(i.key);};
   }
  }
 }
 function renderDetail(){
  detail.replaceChildren();
  const item=all.find(i=>i.key===state.selected);
  const nav=el("div","",detail);nav.style.display="flex";nav.style.gap="6px";
  button(state.view==="note"?"← Previous note":"← Previous change type",nav,()=>step(-1));
  button(state.view==="note"?"Next note →":"Next change type →",nav,()=>step(1));
  if(!item){el("p","Select an item. Its note opens beside the panel.",detail);return;}
  const onNote=all.filter(i=>i.path===item.path&&visible().includes(i));
  el("h4",item.path.split("/").pop()!.replace(/\.md$/i,""),detail);
  button("Open note",detail,()=>host.openNote(item.path));
  if(state.view==="note"&&onNote.length>1)el("p",onNote.length+" items on this note; each is listed above.",detail).className="mdse-muted";
  const t=el("table","",detail);
  const row=(k:string,v:string)=>{const tr=el("tr","",t);el("th",k,tr);const td=el("td","",tr);const pre=el("pre",v,td);pre.style.whiteSpace="pre-wrap";pre.style.margin="0";};
  row("Field",item.field);
  row("Existing value",(item.previous??"(none)")+"\nSource: "+(item.previousSource==="earlier-import"?"an earlier import":item.previousSource==="edited"?"edited in the vault":"unknown"));
  row("Imported value",(item.imported??"(none)")+"\nSource: "+item.source+" · import "+item.importId+(item.at?" · "+item.at:""));
  const earlier=earlierValues(all,item);
  if(earlier.length)row("Earlier imported values",earlier.map(e=>(e.imported??"(none)")+" · "+e.importId).join("\n"));
  row("Change",item.detail);
  if(item.resolution)row("Resolved",item.resolution.choice+" by "+item.resolution.author+" at "+item.resolution.at+(item.resolution.comment?" · "+item.resolution.comment:""));
  if(!item.open){el("p","This item is no longer open on the note.",detail);return;}
  const form=el("div","",detail);form.style.display="grid";form.style.gap="6px";
  const choice=el("select","",form) as HTMLSelectElement;choice.setAttribute("aria-label","Resolution");
  for(const [v,l] of [["keep","Keep existing"],["accept","Accept imported"],["enter","Enter value"]] as const){const o=el("option",l,choice) as HTMLOptionElement;o.value=v;o.disabled=v!=="keep"&&crAutoKind(item.field,item.previous)===null;}
  const value=el("textarea","",form) as HTMLTextAreaElement;value.placeholder="Value (for Enter value)";value.rows=2;value.hidden=true;
  const comment=el("input","",form) as HTMLInputElement;comment.placeholder="Comment (optional)";
  if(crAutoKind(item.field,item.previous)===null)el("p","Accept and Enter cannot be placed automatically for this change: edit the note by hand, then choose Keep existing.",form).className="mdse-muted";
  choice.onchange=()=>{value.hidden=choice.value!=="enter";if(!value.hidden&&!value.value)value.value=item.imported??"";};
  button("Apply resolution",form,()=>void (async()=>{
   if(busy)return;busy=true;
   try{status.textContent=await host.resolve(item,choice.value as ResolutionChoice,choice.value==="enter"?value.value:null,comment.value.trim());const was=flat(),at=was.findIndex(i=>i.key===item.key);await reload(false);const next=flat().find((i,n)=>n>=at&&i.open)??flat().find(i=>i.open);if(next)select(next.key);}
   catch(e){status.textContent=e instanceof Error?e.message:String(e);}
   finally{busy=false;}
  })());
 }
 async function bulk(group:ChangeItem[]){
  if(busy||!bulkAcceptAllowed(group))return;busy=true;let done=0;
  try{for(const i of group.filter(x=>x.open)){await host.resolve(i,"accept",null,"Bulk accept (values from an earlier import)");done++;}status.textContent="Accepted "+done+" item(s).";}
  catch(e){status.textContent="Stopped after "+done+": "+(e instanceof Error?e.message:String(e));}
  finally{busy=false;await reload(false);}
 }
 async function reload(open=false){
  status.textContent="Loading import records…";
  try{({items:all,issues}=await host.load());}catch(e){status.textContent=e instanceof Error?e.message:String(e);return;}
  if(!alive)return;
  renderFilters();
  if(!all.some(i=>i.key===state.selected)){const first=flat()[0];state.selected=first?first.key:"";}
  renderList();renderDetail();save();
  if(open&&state.selected){const i=all.find(x=>x.key===state.selected);if(i)host.openNote(i.path);}
 }
 viewSel.onchange=()=>{state.view=viewSel.value==="type"?"type":"note";save();renderList();renderDetail();};
 importSel.onchange=()=>{state.importId=importSel.value;save();renderList();renderDetail();};
 statusSel.onchange=()=>{state.status=statusSel.value as CrFilter["status"];save();renderList();renderDetail();};
 void reload(false);
 return {destroy(){alive=false;root.replaceChildren();}};
}
