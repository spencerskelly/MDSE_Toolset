/** Connected validation planning: a bounded, read-only projection of existing model relationships.
 * A snapshot is evidence of what the working tree contained, not approval, proof of coverage or a procedure. */
import {buildIndex,incoming,outgoing} from "./index.ts";
import type {ModelIndex,Note,Edge} from "./index.ts";
import type {FlowRecord} from "./flows.ts";
import {requirementText} from "./views.ts";
import {nativeStepNumber} from "./native_definition.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
export interface ValidationPin {
 path:string; uid:string; id:string; pn:string; revision:string; type:string; subtype:string; title:string; status:string;
 hash:string; details:Record<string,string>;
}
export interface ValidationLink {from:string;to:string;kind:string;via:string;owner:string}
export interface ValidationBasis {
 schema:1; target:string; pins:ValidationPin[]; links:ValidationLink[]; issues:string[];
 requirements:string[]; cases:string[]; risks:string[]; setups:string[]; procedures:string[];
}
export interface ValidationPlanRow { [key:string]:string }
const vpHeadings:Record<string,string>={"requirement":"requirement","requirement text":"requirement","acceptance criteria":"acceptance",
 "verification criteria":"acceptance","measurement parameters":"measurements","test setup":"setup","equipment":"equipment","capabilities":"capabilities",
 "initial state":"initial","final state":"final","applicable configurations":"applicability","preconditions":"preconditions","procedure":"procedure",
 "safety constraints":"safety","sample size":"sample","failure effects":"effects","failure causes":"causes","severity":"severity",
 "occurrence":"occurrence","detection":"detection","controls":"controls","calibration":"calibration","connections":"connections",
 "change description":"change","impact":"impact","reason for change":"reason","problem statement":"problem"};
/** Retain explicitly labelled source text; do not extract a number, unit, rating or verdict by guessing. */
export function validationDetails(n:Note):Record<string,string>{
 const result:Record<string,string>={};let key="",fence=false;
 for(const line of n.body.split(/\r?\n/)){
  if(/^\s*(?:~~~|\x60{3})/.test(line)){fence=!fence;continue;}if(fence)continue;
  const h=/^#{1,6}\s+(.+?)\s*$/.exec(line);
  if(h){const heading=h[1]!.toLowerCase();key=Object.hasOwn(vpHeadings,heading)?vpHeadings[heading]!:"";continue;}
  if(key)result[key]=(result[key]??"")+"\n"+line;
 }
 for(const k of Object.keys(result))result[k]=result[k]!.trim();
 if(n.type==="Requirement"&&!result.requirement)result.requirement=requirementText(n);
 // Display literal attribute source lines, including nested usage attributes, without evaluating expressions,
 // units, inheritance or declaring scanner recognition. The exact note/hash remains the authority.
 const attributes=n.block?.split(/\r?\n/).filter(x=>/^\s*attribute\b/.test(x)).map(x=>x.trim())??[];
 if(attributes.length)result["native attribute source lines"]=attributes.join("\n");
 if(n.meta.description)result["model description"]=n.meta.description;
 return result;
}
const vpSort=(a:string,b:string)=>a<b?-1:a>b?1:0;
export function captureValidationBasis(files:ReadonlyMap<string,string>,target:string,model?:ModelIndex):ValidationBasis|null{
 const ix=model??buildIndex(new Map(files)), root=ix.notes.get(target);
 if(!root)return null;
 const names=new Map<string,number>(),uids=new Map<string,number>(),symbols=new Map<string,number>();
 for(const n of ix.notes.values()){
  const name=n.name.toLowerCase();names.set(name,(names.get(name)??0)+1);
  uids.set(n.uid,(uids.get(n.uid)??0)+1);
  for(const symbol of new Set([n.def?.symbol,n.meta.primarySymbol].filter((s):s is string=>!!s)))symbols.set(symbol,(symbols.get(symbol)??0)+1);
 }
 const exact=(n:Note|undefined):n is Note=>!!n&&!!n.uid&&uids.get(n.uid)===1&&files.has(n.path);
 if(!exact(root))return null;
 const pins=new Map<string,ValidationPin>(),links=new Map<string,ValidationLink>(),issues=new Set<string>();
 const reqs=new Set<string>(),cases=new Set<string>(),risks=new Set<string>(),setups=new Set<string>(),procedures=new Set<string>();
 const remember=(n:Note)=>{if(!pins.has(n.path)){pins.set(n.path,{path:n.path,uid:n.uid,id:n.id,pn:n.meta.partNumber??"",revision:n.meta.revision??"",type:n.type,subtype:n.subtype,title:n.title,status:n.status,hash:sha256Text(files.get(n.path)!),details:validationDetails(n)});if(n.status==="Retired")issues.add("Retired context: "+n.path);if(n.warnings.length)issues.add("Native model review: "+n.path+" · "+n.warnings.join("; "));}};
 remember(root);
 const take=(e:Edge):boolean=>{
  const a=ix.notes.get(e.from),b=e.to?ix.notes.get(e.to):undefined,o=ix.notes.get(e.ref?.owner??e.from);
  if(e.reverse||!exact(a)||!exact(b)||!exact(o)|| (e.via==="yaml"&&names.get(e.toSymbol.toLowerCase())!==1) ||
    (e.via==="sysml"&&[a,b,o].some(n=>[n.def?.symbol,n.meta.primarySymbol].filter(Boolean).some(s=>symbols.get(s!)!==1)))){
    issues.add("Unresolved or ambiguous "+e.kind+" relationship: "+e.from+" → "+e.toSymbol);return false;
  }
  remember(a);remember(b);remember(o);
  const link={from:a.path,to:b.path,kind:e.kind,via:e.via,owner:o.path};
  links.set(JSON.stringify(link),link);return true;
 };
 const scope=new Set([target]);
 // A driving change/issue/failure may explicitly point to affected targets. No BOM or general network traversal.
 if(["Info","Issue","Failure Mode"].includes(root.type))for(const e of outgoing(ix,target))if(["drives","affects"].includes(e.kind)&&take(e))scope.add(e.to!);
 for(const p of [...scope])for(const e of outgoing(ix,p))if(["performs","hasDesign","hasState"].includes(e.kind)&&take(e))scope.add(e.to!);
 for(const p of scope){
  const n=ix.notes.get(p)!;if(n.type==="Requirement")reqs.add(p);if(n.type==="Failure Mode")risks.add(p);if(n.type==="Verification")cases.add(p);
  for(const e of incoming(ix,p))if(e.kind==="affects"&&ix.notes.get(e.from)?.type==="Failure Mode"&&take(e))risks.add(e.from);
 }
 const requirementTrace=(p:string)=>{
  for(const e of outgoing(ix,p))if(["satisfies","drives","hasRequirement","verifies","derivedFrom","refines"].includes(e.kind)&&(e.to===null||ix.notes.get(e.to)?.type==="Requirement")&&take(e))reqs.add(e.to!);
  for(const e of incoming(ix,p))if(e.kind==="appliesTo"&&ix.notes.get(e.from)?.type==="Requirement"&&take(e))reqs.add(e.from);
 };
 for(const p of new Set([...scope,...risks]))requirementTrace(p);
 for(const p of [...reqs]){
  for(const e of incoming(ix,p))if(e.kind==="affects"&&ix.notes.get(e.from)?.type==="Failure Mode"&&take(e))risks.add(e.from);
  for(const e of incoming(ix,p))if(e.kind==="verifies"&&ix.notes.get(e.from)?.type==="Verification"&&take(e))cases.add(e.from);
 }
 for(const p of cases){
  // Only explicit links to correctly typed assets count as context; no search by display name.
  for(const e of outgoing(ix,p))if(["uses","references","dependsOn","includes"].includes(e.kind)){
   const n=e.to?ix.notes.get(e.to):undefined;if(!n||!["Setup","Procedure"].includes(n.type))continue;
   if(take(e))(n.type==="Setup"?setups:procedures).add(n.path);
  }
 }
 // Inspect explicit native specialization sources recursively (definitions, not propagated test applicability).
 // Do not follow BOM/where-used or infer inherited acceptance limits.
 const parents=[...pins.keys()],visited=new Set(parents);
 for(const p of parents)for(const e of outgoing(ix,p))if(e.kind==="specializes"&&e.via==="sysml"&&take(e)&&!visited.has(e.to!)){
  visited.add(e.to!);parents.push(e.to!);
 }
 // Discover documented change and issue notes that explicitly point at already traced context.
 // This is a single incoming hop, not a traversal of other affected branches or an approval inference.
 for(const p of [...pins.keys()])for(const e of incoming(ix,p)){
  const source=ix.notes.get(e.from);
  if(["drives","affects"].includes(e.kind)&&source&&(source.type==="Issue"||source.type==="Info"&&source.subtype==="change"))take(e);
 }
 const ordered=(s:Set<string>)=>[...s].sort(vpSort);
 return {schema:1,target,pins:[...pins.values()].sort((a,b)=>vpSort(a.path,b.path)),links:[...links.values()].sort((a,b)=>vpSort(JSON.stringify(a),JSON.stringify(b))),
  issues:ordered(issues),requirements:ordered(reqs),cases:ordered(cases),risks:ordered(risks),setups:ordered(setups),procedures:ordered(procedures)};
}
export const validationBasisHash=(basis:ValidationBasis):string=>sha256Text(JSON.stringify(basis));
export type ValidationElementStatus="Newly related"|"Source changed"|"Path changed"|"No longer in trace"|"Unchanged";
export interface ValidationElementDelta {
 status:ValidationElementStatus; before?:ValidationPin; current?:ValidationPin;
 fields:{label:string;before:string;current:string}[];
}
export function validationTargetMatches(before:ValidationBasis,current:ValidationBasis):boolean{
 const a=before.pins.find(p=>p.path===before.target),b=current.pins.find(p=>p.path===current.target);
 return !!a?.uid&&a.uid===b?.uid;
}
/** Read-only comparison. Pair unique stable UIDs, never a shared name, PN or display ID.
 * Link witnesses compare exactly (including path and owner); a moved note does not silently re-pin a plan. */
export function compareValidationBases(before:ValidationBasis,current:ValidationBasis){
 if(!validationTargetMatches(before,current))return null;
 const paired=new Set<ValidationPin>(),elements:ValidationElementDelta[]=[];
 const groups=(pins:ValidationPin[])=>{const m=new Map<string,ValidationPin[]>();for(const p of pins){const g=m.get(p.uid)??[];g.push(p);m.set(p.uid,g);}return m;};
 const oldUIDs=groups(before.pins),newUIDs=groups(current.pins);
 const fields=(a:ValidationPin|undefined,b:ValidationPin|undefined)=>{
  const pairs:{label:string;before:string;current:string}[]=[];
  for(const k of ["path","id","pn","revision","type","subtype","title","status"] as const)
   if((a?.[k]??"")!==(b?.[k]??""))pairs.push({label:k,before:a?.[k]??"",current:b?.[k]??""});
  for(const k of [...new Set([...Object.keys(a?.details??{}),...Object.keys(b?.details??{})])].sort(vpSort))
   if((a?.details[k]??"")!==(b?.details[k]??""))pairs.push({label:k,before:a?.details[k]??"",current:b?.details[k]??""});
  return pairs;
 };
 for(const a of before.pins){
  const matches=newUIDs.get(a.uid)??[];
  const b=a.uid&&matches.length===1&&oldUIDs.get(a.uid)?.length===1?matches[0]:undefined;
  if(b)paired.add(b);
  elements.push({before:a,...(b?{current:b}:{}),status:!b?"No longer in trace":a.path!==b.path?"Path changed":a.hash!==b.hash||JSON.stringify(a)!==JSON.stringify(b)?"Source changed":"Unchanged",fields:fields(a,b)});
 }
 for(const b of current.pins)if(!paired.has(b))elements.push({current:b,status:"Newly related",fields:fields(undefined,b)});
 const oldKeys=new Set(before.links.map(l=>JSON.stringify(l))),newKeys=new Set(current.links.map(l=>JSON.stringify(l)));
 return {elements,addedLinks:current.links.filter(l=>!oldKeys.has(JSON.stringify(l))),removedLinks:before.links.filter(l=>!newKeys.has(JSON.stringify(l))),
  newIssues:current.issues.filter(x=>!before.issues.includes(x)),resolvedIssues:before.issues.filter(x=>!current.issues.includes(x))};
}
/** Saved Change records are separate from model notes; exact identity overlap is discovery, not proof of impact.
 * Historical pins are included as candidates even when a relationship has since gone away. Never assert that a
 * proposal marker proves review, authorization, implementation or current source validity. */
export function validationRelatedChanges(bases:ValidationBasis[],records:{path:string;rec:FlowRecord}[]){
 const uids=new Set(bases.flatMap(b=>b.pins.map(p=>p.uid)));
 const out:{path:string;id:string;title:string;recordState:string;reason:string;verification:string;matches:{uid:string;path:string;revision:string;kind:string}[]}[]=[];
 for(const {path,rec} of records){
  if(rec.flow!=="CHG"||!rec.changeBasis)continue;
  const b=rec.changeBasis;
  const matches=new Map<string,{uid:string;path:string;revision:string;kind:string}>();
  const add=(x:{uid:string;path:string;revision:string},kind:string)=>{
   if(!x||typeof x.uid!=="string"||!x.uid||typeof x.path!=="string"||typeof x.revision!=="string"||!uids.has(x.uid))return;
   matches.set(JSON.stringify([x.uid,x.path,x.revision]),{uid:x.uid,path:x.path,revision:x.revision,kind});
  };
  add(b,"Recorded target");
  if(Array.isArray(b.scope))for(const x of b.scope){
   if(!x||matches.has(JSON.stringify([x.uid,x.path,x.revision])))continue;
   add(x,"Recorded scope overlap");
  }
  if(matches.size)out.push({path,id:rec.flowId,title:rec.pickTitle,recordState:rec.changeProposal?"Proposal recorded — review not verified":rec.status==="complete"?"Historical record — authority not verified":"Draft",
   reason:typeof rec.vals?.["rs.stmt"]==="string"?rec.vals["rs.stmt"]:"",verification:typeof rec.vals?.["chg.verify"]==="string"?rec.vals["chg.verify"]:"",matches:[...matches.values()]});
 }
 return out;
}

export function validationBasisIssue(basis:ValidationBasis|undefined,files:ReadonlyMap<string,string>,target:string):string{
 if(!basis||basis.target!==target)return "Capture the exact current validation scope.";
 const fresh=captureValidationBasis(files,target);
 if(fresh&&!validationTargetMatches(basis,fresh))return "The target at this path has a different UID. Retain the plan; select a new plan for that target.";
 if(!fresh||validationBasisHash(fresh)!==validationBasisHash(basis))return "The validation scope or source changed. Preserve the previous basis; capture a new basis and review selections.";
 return "";
}
/** Explicit draft occurrence keys are local to the TPL record. Legacy single-case rows retain their UID key.
 * No migration on read; repeat is an explicit edit, and the earlier gap/check references then need review. */
export const validationOccurrenceKey=(row:ValidationPlanRow):string=>row.occurrenceId||row.caseUid||"";
export function validationRepeatCase(rec:FlowRecord,row:ValidationPlanRow):string{
 if(rec.flow!=="TPL"||rec.status!=="open"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"])return "Historical plan retained read-only.";
 const rows=rec.rows.cases??[],basis=rec.validationBases?.at(-1);
 if(!basis||!rows.includes(row)||!basis.cases.includes(row.casePath??"")||!basis.pins.some(p=>p.path===row.casePath&&p.uid===row.caseUid&&p.hash===row.caseHash&&p.status!=="Retired"))return "Choose a current exact captured case.";
 let next=Math.max(0,...rows.map(r=>/^occ-\d+$/.test(r.occurrenceId??"")?Number(r.occurrenceId!.slice(4)):0));
 const key=()=> "occ-"+String(++next).padStart(4,"0");
 if(!row.occurrenceId)row.occurrenceId=key();
 const clone={...row,occurrenceId:key(),inc:"No",sampleContext:"",applicability:"",setup:"",initial:"",final:"",equipment:"",review:"New occurrence: explicitly review configuration/sample, setup and conditions"};
 for(const k of ["setupUid","setupPath","setupRev","setupHash","setupPin","setupHistory","setupAssessment","setupRationale","setupPrerequisites"])delete (clone as ValidationPlanRow)[k];
 rows.push(clone);return "";
}
export function validationPlanHistoryIssue(prior:FlowRecord,next:FlowRecord):string{
 const before=prior.rows.cases??[],after=next.rows.cases??[];
 for(const r of before){
  if(!r.occurrenceId&&!r.setupHistory&&!r.setupPin&&!r.setupPath)continue;
  const priorPin=retainedSetupPin(prior,r);
  if(r.setupPath&&!priorPin)return "Earlier exact setup assignment cannot be resolved; retain legacy evidence.";
  const matches=after.filter(n=>r.occurrenceId?n.occurrenceId===r.occurrenceId:n.caseUid===r.caseUid&&n.casePath===r.casePath&&n.caseHash===r.caseHash&&(!priorPin||retainedSetupPin(next,n)===priorPin||setupHistory(n)?.some(p=>p.pin===priorPin)));
  if(matches.length!==1||["caseUid","casePath","caseHash","caseRev"].some(k=>matches[0]![k]!==r[k]))return "Retain exact plan occurrence identity; deselect rather than delete or re-pin.";
  const old=setupHistory(r),fresh=setupHistory(matches[0]!);
  if(!old||!fresh||old.some((p,i)=>JSON.stringify(p)!==JSON.stringify(fresh[i])))return "Retain earlier setup selection history.";
  if(priorPin&&priorPin!==retainedSetupPin(next,matches[0]!)&&!fresh.slice(old.length).some(p=>p.pin===priorPin))return "Retain prior selected setup pin before changing selection.";
 }
 return "";
}
/** Selection is coverage intent, never a passing result. Repeats require distinct explicit occurrence IDs and contexts. */
export function validationCoverage(basis:ValidationBasis,rows:ValidationPlanRow[]){
 const pins=new Map(basis.pins.map(p=>[p.path,p]));
 const selected=rows.filter(r=>r.inc==="Yes");
 const valid=selected.filter(r=>{
  const peers=selected.filter(x=>x.casePath===r.casePath);
  const context=(x:ValidationPlanRow)=>JSON.stringify([x.applicability?.trim(),x.sampleContext?.trim()]);
  return basis.cases.includes(r.casePath??"")&&pins.get(r.casePath??"")?.uid===r.caseUid&&pins.get(r.casePath??"")?.hash===r.caseHash&&pins.get(r.casePath??"")?.status!=="Retired"&&
   selected.filter(x=>validationOccurrenceKey(x)===validationOccurrenceKey(r)).length===1&&
   (peers.length===1||peers.every(x=>/^occ-\d{4,}$/.test(x.occurrenceId??"")&&!!x.applicability?.trim()&&!!x.sampleContext?.trim()&&peers.filter(y=>context(x)===context(y)).length===1));
 });
 const requirements=basis.requirements.map(path=>{
  const candidates=basis.links.filter(l=>l.kind==="verifies"&&l.to===path&&basis.cases.includes(l.from)).map(l=>l.from);
  const planned=[...new Set(candidates.filter(p=>valid.some(r=>r.casePath===p)))];
  return {path,candidates:[...new Set(candidates)],planned};
 });
 return {requirements,unresolved:selected.filter(r=>!valid.includes(r)),selected:valid};
}
/** Plan order is user order. Identify review gaps, never create an operating or safety instruction by inference. */
export function validationGapReview(rows:ValidationPlanRow[]){
 const planned=rows.filter(r=>r.inc==="Yes"),gaps:{after:string;before:string;reason:string}[]=[];
 for(const [i,r] of planned.entries()){
  const label=validationOccurrenceKey(r)||r.test||"Unresolved case",prev=planned[i-1],after=prev?(validationOccurrenceKey(prev)||prev.test||"Unresolved case"):"Plan start";
  if(r.setupPin&&r.setupAssessment!=="Reviewed compatible")gaps.push({after,before:label,reason:"Manual setup compatibility is unknown or incompatible; resolve before issue."});
  if(!r.setup?.trim()||!r.initial?.trim()||!r.final?.trim())gaps.push({after,before:label,reason:"Missing setup or operational state; confirm applicability."});
  if(prev&&JSON.stringify([prev.setup,prev.setupUid??"",prev.setupHash??""])!==JSON.stringify([r.setup,r.setupUid??"",r.setupHash??""]))gaps.push({after,before:label,reason:"Setup changes; define bridging procedure and safety checks."});
  if(!prev||!prev.final?.trim()||!r.initial?.trim()||prev.final.trim()!==r.initial.trim())gaps.push({after,before:label,reason:prev?"State transition requires review.":"Define initial preparation and entry checks."});
 }
 if(planned.length){const last=planned.at(-1)!;gaps.push({after:validationOccurrenceKey(last)||last.test||"Unresolved case",before:"Plan end",reason:"Define exit checks and safe restoration as applicable."});}
 return gaps;
}
/** Validate supplied plan-specific inputs only when they are recorded as a checked planning section.
 * Unfilled optional tables are allowed. Coverage gaps remain visible; this is not a plan-issue gate. */
export function validationDraftProblems(basis:ValidationBasis,rows:ValidationPlanRow[],gaps:ValidationPlanRow[],checks:ValidationPlanRow[]):string[]{
 const problems:string[]=[],coverage=validationCoverage(basis,rows),selected=coverage.selected;
 for(const row of selected){const issue=validationSetupIssue(basis,row);if(issue)problems.push((row.caseUid||row.test)+": "+issue);}
 if(coverage.unresolved.length)problems.push("Selected case rows need current exact identity and distinct repeat occurrence/configuration/sample context.");
 const full=(s:string|undefined)=>!!s?.trim();
 const adjacent=["Plan start",...selected.map(validationOccurrenceKey),"Plan end"];
 for(const [i,g] of gaps.entries()){
  if(!g.after||!g.before||adjacent.findIndex((x,j)=>x===g.after&&adjacent[j+1]===g.before)<0)
   problems.push("Gap step "+(i+1)+": select adjacent exact occurrence keys / case UIDs (or Plan start/end) in the current valid sequence.");
  if(!["Procedural","Safety checkpoint","Measurement / observation"].includes(g.kind??"")||!full(g.action)||!full(g.expected))
   problems.push("Gap step "+(i+1)+": kind, action and expected condition are required.");
 }
 for(const [i,c] of checks.entries()){
  const row=selected.find(r=>validationOccurrenceKey(r)===(c.occurrenceId||c.caseUid));
  const req=basis.pins.find(p=>p.type==="Requirement"&&p.uid===c.reqUid);
  if(!row||!req||!basis.links.some(l=>l.kind==="verifies"&&l.from===row.casePath&&l.to===req.path))
   problems.push("Check "+(i+1)+": exact selected case and explicitly linked requirement UIDs are required.");
  if(!full(c.quantity)||!full(c.reason))problems.push("Check "+(i+1)+": quantity/observation and source rationale are required.");
  const min=c.min?.trim()??"",max=c.max?.trim()??"";
  const numeric=(v:string)=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v)&&Number.isFinite(Number(v));
  if(min||max){
   if(!full(c.unit)||(min&&!numeric(min))||(max&&!numeric(max))||(min&&max&&Number(min)>Number(max)))problems.push("Check "+(i+1)+": numeric limits require explicit unit and valid ordered finite bounds.");
  }else if(!full(c.expected))problems.push("Check "+(i+1)+": record a numeric bound or qualitative expected result.");
 }
 return problems;
}
/** A planned setup assignment reuses only an exact captured Setup definition. It says nothing about capability fit. */
export function validationAssignSetup(basis:ValidationBasis,row:ValidationPlanRow,path:string):string{
 const p=basis.pins.find(p=>p.path===path&&p.type==="Setup"&&p.status!=="Retired"&&basis.setups.includes(path));
 if(!p)return "Select a current captured Setup definition.";
 row.setup=p.title;row.setupPath=p.path;row.setupUid=p.uid;row.setupRev=p.revision;row.setupHash=p.hash;
 return "";
}
export function validationSetupIssue(basis:ValidationBasis,row:ValidationPlanRow):string{
 if(row.setupPin){
  const p=parsePlanSetup(row.setupPin);
  return p&&p.uid===row.setupUid&&p.path===row.setupPath&&p.hash===row.setupHash&&p.title===row.setup&&p.revision===row.setupRev&&row.setupAssessment&&["Reviewed compatible","Reviewed incompatible","Unknown / review needed"].includes(row.setupAssessment)&&row.setupRationale?.trim()&&row.setupPrerequisites?.trim()?"":"Manual exact setup selection needs assessment, rationale, prerequisites and consistent pin.";
 }
 if(!row.setupPath&&!row.setupUid&&!row.setupHash)return ""; // legacy/free-text planning hint, not a definition
 const p=basis.pins.find(p=>p.path===row.setupPath&&p.type==="Setup"&&p.status!=="Retired"&&basis.setups.includes(p.path));
 return p&&p.uid===row.setupUid&&p.hash===row.setupHash&&p.revision===row.setupRev&&p.title===row.setup?"":"Setup assignment is stale or unresolved; select the exact current Setup again.";
}
/** Malformed persisted snapshots must not become navigable or accepted as planning evidence. */
export function isValidationBasis(x:unknown):x is ValidationBasis{
 if(!x||typeof x!=="object")return false;
 const b=x as ValidationBasis;
 const strings=(a:unknown):a is string[]=>Array.isArray(a)&&a.every(v=>typeof v==="string");
 const props=(o:unknown,keys:string[])=>!!o&&typeof o==="object"&&keys.every(k=>typeof (o as Record<string,unknown>)[k]==="string");
 if(b.schema!==1||typeof b.target!=="string"||!Array.isArray(b.pins)||!Array.isArray(b.links)||
    ![b.issues,b.requirements,b.cases,b.risks,b.setups,b.procedures].every(strings))return false;
 if(b.pins.some(p=>!props(p,["path","uid","id","pn","revision","type","subtype","title","status","hash"])||
   !/^[a-f0-9]{64}$/.test(p.hash)||!p.details||typeof p.details!=="object"||Array.isArray(p.details)||Object.values(p.details).some(v=>typeof v!=="string")))return false;
 const paths=new Set(b.pins.map(p=>p.path));
 if(paths.size!==b.pins.length||!paths.has(b.target))return false;
 if([b.requirements,b.cases,b.risks,b.setups,b.procedures].some(a=>a.some(p=>!paths.has(p))))return false;
 return b.links.every(l=>props(l,["from","to","kind","via","owner"])&&[l.from,l.to,l.owner].every(p=>paths.has(p)));
}

// Reusable definition proposal: explicit selection of native references, never a second model authority.
export const isDefinitionDraftFlow=(flow:string):boolean=>["VCS","RQD","FME"].includes(flow);
const vdKinds=["Verification case","Procedure","Setup"];
const vdType:Record<string,string>={"Verification case":"Verification","Procedure":"Procedure","Setup":"Setup"};
const vdCatalogTypes=new Set(["Requirement","Failure Mode","Verification","Procedure","Setup","Object","Behavior","Condition","Use Case","Issue","Info","Document"]);
export function validationDefinitionCatalog(files:ReadonlyMap<string,string>,ix=buildIndex(new Map(files))){
 const counts=new Map<string,number>();for(const n of ix.notes.values())counts.set(n.uid,(counts.get(n.uid)??0)+1);
 return [...ix.notes.values()].filter(n=>vdCatalogTypes.has(n.type)&&!!n.uid&&counts.get(n.uid)===1&&n.status!=="Retired"&&files.has(n.path)).map(n=>({
  path:n.path,uid:n.uid,type:n.type,title:n.title,revision:n.meta.revision??"",hash:sha256Text(files.get(n.path)!),details:JSON.stringify(validationDetails(n))
 })).sort((a,b)=>vpSort(a.type,b.type)||vpSort(a.path,b.path));
}
export function validationDefinitionSelect(rec:FlowRecord,files:ReadonlyMap<string,string>,path:string,expectedHash:string):string{
 if(!isDefinitionDraftFlow(rec.flow)||rec.status!=="open")return "Definition draft is read-only.";
 const p=validationDefinitionCatalog(files).find(x=>x.path===path&&x.hash===expectedHash);
 if(!p)return "Exact source changed, retired or ambiguous. Refresh the catalog.";
 const rows=rec.rows.vcsRefs??=[];
 if(rows.some(r=>r.state==="Active"&&r.uid===p.uid))return "An active reference for this UID exists; withdraw it before selecting another revision.";
 rows.push({...p,state:"Active",reason:""});return "";
}
function vdNumber(x:string|undefined):boolean{return !!x?.trim()&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(x.trim())&&Number.isFinite(Number(x));}
function vdBounds(row:ValidationPlanRow,mandatoryBoth:boolean):boolean{
 const a=row.min?.trim(),b=row.max?.trim();
 return !!(row.unit?.trim()&&(mandatoryBoth?a&&b:a||b)&&(!a||vdNumber(a))&&(!b||vdNumber(b))&&(!a||!b||Number(a)<=Number(b)));
}
export function validationDefinitionProblems(rec:FlowRecord,section:string):string[]{
 const v=rec.vals,refs=rec.rows.vcsRefs??[],active=refs.filter(r=>r.state==="Active"),out:string[]=[];
 if(rec.flow!=="VCS"){
  const target=rec.validationBases?.at(-1)?.pins.find(p=>p.path===rec.pick);
  if(section==="define-scope"){
   if(!["New definition","Revise existing definition","Review existing definition"].includes(v["vcs.intent"]??""))out.push("Choose a definition action.");
   const type=rec.flow==="RQD"?"Requirement":"Failure Mode";
   if(v["vcs.intent"]!=="New definition"&&target?.type!==type)out.push("Select an exact existing "+type+" note for revision or review.");
   if(active.some(r=>!r.reason?.trim()))out.push("Record applicability and purpose for each selected reference.");
   if(rec.flow==="FME"&&v["fme.subjectUid"]&&!active.some(r=>r.uid===v["fme.subjectUid"]))out.push("Selected Failure Mode subject is no longer an active exact reference; clear or reselect.");
  }
  if(section==="define-reusable-content"&&rec.flow==="RQD"){
   if(!["functional","design","standard","stakeholder","engineering"].includes(v["rqd.subtype"]??""))out.push("Choose a governed requirement subtype.");
   if(!["Test","Analysis","Inspection","Demonstration","Unknown — review required"].includes(v["rqd.method"]??""))out.push("Choose a verification method or explicit unknown.");
  }
  if(section==="define-reusable-content"&&rec.flow==="FME"){
   const mode=v["fme.ratingMode"]??"";
   if(["fme.s","fme.o","fme.d","fme.ap","fme.scaleRef","fme.sReason","fme.oReason","fme.dReason","fme.apReason"].some(k=>v[k]?.trim()))out.push("Rating assertions cannot be submitted in the unrated pilot.");
   if(mode!=="Unrated — review pending")out.push("Pilot requires unrated FMEA. Prior rating assertions remain historical; approved scale/policy unavailable.");
  }
  return out;
 }
 if(section==="define-scope"){
  if(!vdKinds.includes(v["vcs.kind"]??""))out.push("Choose a definition type.");
  if(!["New definition","Revise existing definition","Review existing definition"].includes(v["vcs.intent"]??""))out.push("Choose a definition action.");
  const target=rec.validationBases?.at(-1)?.pins.find(p=>p.path===rec.pick);
  if(["Revise existing definition","Review existing definition"].includes(v["vcs.intent"]??"")&&target?.type!==vdType[v["vcs.kind"]??""])out.push("For revision or review, select the existing definition of the chosen type as the exact target.");
  if(v["vcs.kind"]==="Verification case"&&!active.some(r=>r.type==="Requirement")&&target?.type!=="Requirement")out.push("Select at least one exact requirement objective, or start on that requirement.");
  if(active.some(r=>!r.reason?.trim()))out.push("Record applicability and purpose for each selected reference, even if already linked.");
 }
 if(section==="define-reusable-content"){
  if(!vdKinds.includes(v["vcs.kind"]??""))out.push("Choose definition type in Define scope.");
  if(v["vcs.kind"]==="Verification case"){
   const target=rec.validationBases?.at(-1)?.pins.find(p=>p.path===rec.pick),objectives=new Set(active.filter(r=>r.type==="Requirement").map(r=>r.uid));
   if(target?.type==="Requirement")objectives.add(target.uid);
   const rows=rec.rows.vcsCriteria??[];if(!rows.length)out.push("Add an acceptance criterion.");
   for(const [i,r] of rows.entries()){
    const common=objectives.has(r.requirementUid??"")&&r.quantity?.trim()&&r.condition?.trim()&&r.method?.trim()&&r.source?.trim();
    const numeric=r.kind==="Numeric"&&vdBounds(r,false)&&!!r.unitBasis?.trim()&&!r.expected?.trim()&&(!r.tolerance?.trim()||vdNumber(r.tolerance)&&Number(r.tolerance)>=0);
    const qualitative=r.kind==="Qualitative"&&r.expected?.trim()&&![r.unit,r.min,r.max,r.tolerance,r.unitBasis].some(x=>x?.trim());
    if(!common||!numeric&&!qualitative)out.push("Criterion "+(i+1)+": exact requirement objective, condition, method, source and numeric unit/bounds basis or qualitative outcome required; do not mix.");
   }
  }
  if(v["vcs.kind"]==="Procedure"){
   const rows=rec.rows.vcsSteps??[];
   if(!rows.some(r=>r.state==="Active"))out.push("Add at least one active step.");
   for(const r of rows.filter(r=>r.state==="Active"))if(!r.action?.trim()||!r.expected?.trim())out.push(r.stepId+": action and expected condition required.");
  }
  if(v["vcs.kind"]==="Setup"){
   const rows=rec.rows.vcsCapabilities??[];if(!rows.length)out.push("Record at least one declared or unknown capability.");
   for(const [i,r] of rows.entries()){
    const known=r.state==="Declared"&&vdBounds(r,true)&&vdNumber(r.precision)&&Number(r.precision)>=0;
    const unknown=r.state==="Unknown"&&![r.unit,r.min,r.max,r.precision].some(x=>x?.trim());
    if(!r.quantity?.trim()||!r.source?.trim()||!known&&!unknown)out.push("Capability "+(i+1)+": declared quantity, unit, ordered bounds, precision and source or explicit unknown rationale.");
   }
  }
 }
 return out;
}
/** Preserve reference identity and withdrawn history. No changing a pinned source in place. */
export function validationDefinitionHistoryIssue(prior:FlowRecord,next:FlowRecord):string{
 if(prior.vals["vcs.kind"]&&prior.vals["vcs.kind"]!==next.vals["vcs.kind"])return "Saved definition type is fixed. Start another definition draft.";
 const old=prior.rows.vcsRefs??[],rows=next.rows.vcsRefs??[];
 if(old.some((r,i)=>{const n=rows[i];return !n||["uid","path","hash","revision","title","type","details"].some(k=>r[k]!==n[k])||r.state==="Withdrawn"&&JSON.stringify(r)!==JSON.stringify(n);}))return "Retain all earlier reference pins; withdraw instead of deleting or replacing them.";
 const steps=next.rows.vcsSteps??[];
 if((prior.rows.vcsSteps??[]).some((r,i)=>!steps[i]||steps[i]!.stepId!==r.stepId||r.state==="Withdrawn"&&JSON.stringify(r)!==JSON.stringify(steps[i])))return "Retain stable procedure step identities and withdrawal history.";
 return "";
}
export function validationDefinitionSourceIssue(rec:FlowRecord,files:ReadonlyMap<string,string>):string{
 if(!isDefinitionDraftFlow(rec.flow))return "";
 if(rec.status!=="open")return "Reusable definition drafts cannot be closed or authorized here.";
 const basis=rec.validationBases?.at(-1);
 const issue=validationBasisIssue(basis,files,rec.pick);if(issue)return issue;
 if(basis?.pins.find(p=>p.path===rec.pick)?.status==="Retired")return "Retired target; do not author against it.";
 const cat=validationDefinitionCatalog(files),refs=rec.rows.vcsRefs??[],uids=new Set<string>();
 for(const r of refs){
  if(!["Active","Withdrawn"].includes(r.state??"")||!r.uid||!r.path||!/^[a-f0-9]{64}$/.test(r.hash??""))return "Malformed reference evidence.";
  if(r.state==="Withdrawn")continue;
  const p=cat.find(p=>p.path===r.path);
  if(!p||Object.entries(p).some(([k,v])=>r[k]!==v)||uids.has(r.uid))return "Referenced source stale, missing, ambiguous or duplicated: "+r.path+". Withdraw and reselect deliberately.";
  uids.add(r.uid);
 }
 const steps=rec.rows.vcsSteps??[],seed=rec.vals["vcs.nativeProcedureSeed"];
 if(seed&&(!/^[a-f0-9]{64}$/.test(seed)||rec.flow!=="VCS"||rec.vals["vcs.kind"]!=="Procedure"||sha256Text(files.get(rec.pick)??"")!==seed))return "Existing Procedure source changed; retain seeded draft and start fresh.";
 if(steps.some((r,i)=>(seed||rec.vals["vcs.nativeLineageHead"]?!nativeStepNumber(r.stepId??""):r.stepId!=="step-"+String(i+1).padStart(4,"0"))||!["Active","Withdrawn"].includes(r.state??""))||new Set(steps.map(r=>r.stepId)).size!==steps.length)return "Malformed or reused procedure step identity.";
 const subject=rec.vals["fme.subjectUid"];
 if(subject&&rec.flow!=="FME")return "Failure Mode subject is only applicable to FMEA.";
 // A withdrawn subject is an editable gap until a checked handoff/preview,
 // never a native assertion; no automatic reassignment.
 return "";
}

type PlanSetupPin=ReturnType<typeof validationDefinitionCatalog>[number]; // exact literal catalog evidence
type PlanSetupHistory={pin:string;assessment:string;rationale:string;prerequisites:string;at:string;by:string}; // retained assignment history
function parsePlanSetup(raw:string):PlanSetupPin|null{
 try{const p=JSON.parse(raw);return p&&p.type==="Setup"&&["uid","path","title","revision","hash","details"].every(k=>typeof p[k]==="string")&&p.uid&&p.path&&/^[a-f0-9]{64}$/.test(p.hash)?p:null;}catch{return null;}
}
function setupHistory(row:ValidationPlanRow):PlanSetupHistory[]|null{
 try{const h=JSON.parse(row.setupHistory||"[]");return Array.isArray(h)&&h.every(p=>p&&parsePlanSetup(p.pin)&&["assessment","rationale","prerequisites","at","by"].every(k=>typeof p[k]==="string")&&Number.isFinite(Date.parse(p.at)))?h:null;}catch{return null;}
}
function retainedSetupPin(rec:FlowRecord,row:ValidationPlanRow):string{
 if(row.setupPin)return row.setupPin;
 if(!row.setupPath)return "";
 for(const b of rec.validationBases??[]){
  const p=b.pins.find(p=>p.type==="Setup"&&p.path===row.setupPath&&p.uid===row.setupUid&&p.hash===row.setupHash&&p.revision===row.setupRev&&p.title===row.setup);
  if(p)return JSON.stringify({path:p.path,uid:p.uid,type:p.type,title:p.title,revision:p.revision,hash:p.hash,details:JSON.stringify(p.details)});
 }
 return "";
}
export function validationWithdrawSetup(rec:FlowRecord,row:ValidationPlanRow,now=new Date()):string{
 if(rec.flow!=="TPL"||rec.status!=="open"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"]||!(rec.rows.cases??[]).includes(row))return "Historical plan retained read-only.";
 const history=setupHistory(row);if(!history)return "Malformed retained setup history.";
 const retained=retainedSetupPin(rec,row);
 if(row.setupPath&&!retained)return "Earlier exact setup assignment cannot be resolved; retain legacy evidence.";
 if(retained){
  if(!parsePlanSetup(retained))return "Malformed exact setup selection.";
  history.push({pin:retained,assessment:row.setupAssessment??"",rationale:row.setupRationale??"",prerequisites:row.setupPrerequisites??"",at:now.toISOString(),by:rec.author});
  row.setupHistory=JSON.stringify(history);
 }
 for(const k of ["setupPin","setupPath","setupUid","setupRev","setupHash","setupAssessment","setupRationale","setupPrerequisites"])delete row[k];
 row.setup="";return "";
}
export function validationSelectPlanSetup(rec:FlowRecord,row:ValidationPlanRow,files:ReadonlyMap<string,string>,path:string,hash:string,now=new Date()):string{
 if(rec.flow!=="TPL"||rec.status!=="open"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"]||!(rec.rows.cases??[]).includes(row))return "Plan is read-only or occurrence missing.";
 const p=validationDefinitionCatalog(files).find(p=>p.type==="Setup"&&p.path===path&&p.hash===hash);
 if(!p)return "Select a current exact non-retired Setup UID; refresh the catalog.";
 const issue=validationWithdrawSetup(rec,row,now);if(issue)return issue;
 row.setupPin=JSON.stringify(p);row.setup=p.title;row.setupPath=p.path;row.setupUid=p.uid;row.setupHash=p.hash;row.setupRev=p.revision;
 row.setupAssessment="Unknown / review needed";row.setupRationale="";row.setupPrerequisites="";return "";
}
/** Guard active exact setup pins on draft save, not only on the initial selection UI. */
export function validationPlanSourceIssue(rec:FlowRecord,files:ReadonlyMap<string,string>):string{
 const rows=rec.rows.cases??[],ids=rows.filter(r=>r.occurrenceId).map(r=>r.occurrenceId!);
 if(ids.some(id=>!/^occ-\d{4,}$/.test(id))||new Set(ids).size!==ids.length)return "Malformed or duplicate plan occurrence identity.";
 const cat=rows.some(r=>r.setupPin)?validationDefinitionCatalog(files):[];
 for(const row of rows){
  if(!setupHistory(row))return "Malformed setup withdrawal history.";
  if(!row.setupPin)continue;
  const p=parsePlanSetup(row.setupPin);
  if(!p||p.path!==row.setupPath||p.uid!==row.setupUid||p.hash!==row.setupHash||p.revision!==row.setupRev||p.title!==row.setup)return "Malformed exact setup pin.";
  if(row.inc==="Yes"&&!cat.some(c=>JSON.stringify(c)===row.setupPin))return "Selected manual setup source changed, retired or ambiguous; withdraw and explicitly reselect.";
 }
 return "";
}
