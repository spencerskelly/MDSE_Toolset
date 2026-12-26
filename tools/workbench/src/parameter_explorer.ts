import type { ModelIndex } from "./index.ts";
import { buildEffectiveParameterIndex, epIsAbstract, epNumericKey, epRefreshPackage } from "./effective_parameters.ts";
import type { EPValue, EPRow } from "./effective_parameters.ts";
import { extRefsOf } from "./ext_files.ts";
import { h } from "./ui.ts";

function epDownloadRefresh(data:object):void {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  const a=h("a",{href:url,download:"MDSE_Private_Parameter_Refresh.json"}); a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function mountParameterExplorer(ix: ModelIndex, open: (path:string)=>void): HTMLElement {
  const {rows,all} = buildEffectiveParameterIndex(ix);
  const root = h("div",{class:"pane"},h("h2",{},"Technical parameters"),
    h("p",{class:"mut"},"Read-only live model view. Unassigned ≠ zero; not modeled ≠ not applicable. Units are declared/review units, not converted. No external files opened or vault changes made."));
  const fields = [...new Set(rows.flatMap(r=>[...r.values.keys()]))].sort();
  const keys = new Map<string,string>();
  for (const r of rows) for (const v of r.values.values()) { const k=epNumericKey(v); if(k) keys.set(k,v.name+" · "+v.unit+" · "+v.declaration); }
  const select = (label:string,options:Array<[string,string]>) => h("select",{"aria-label":label},h("option",{value:""},label),...options.map(([v,t])=>h("option",{value:v},t))) as HTMLSelectElement;
  const query = h("input",{type:"search",placeholder:"Part number, revision, name or UID","aria-label":"Search parts"}) as HTMLInputElement;
  const ancestor = select("Any abstract definition",[...all.values()].filter(r=>epIsAbstract(r.note)).map(r=>[r.note.path,r.note.title+" · "+r.note.path]));
  const field = select("Any parameter",fields.map(f=>[f,f]));
  const state = select("Any value state",["assigned","unassigned","not modeled","conflict","unsupported"].map(s=>[s,s]));
  const valueQuery = h("input",{type:"search",placeholder:"Assigned value contains…","aria-label":"Filter assigned values"}) as HTMLInputElement;
  const numeric = select("Exact numeric declaration / unit",[...keys].sort((a,b)=>a[1].localeCompare(b[1])));
  const min = h("input",{type:"number",step:"any",placeholder:"Minimum","aria-label":"Minimum"}) as HTMLInputElement;
  const max = h("input",{type:"number",step:"any",placeholder:"Maximum","aria-label":"Maximum"}) as HTMLInputElement;
  const selected = new Set<string>(), docs = new Set<string>(), results=h("div"), compare=h("div");
  let page=0;
  const title=(r:EPRow)=>[r.note.meta.partNumber||r.note.id,r.note.meta.revision||"master / unrevisioned",r.note.title].filter(Boolean).join(" · ");
  const describe=(v:EPValue|undefined,r:EPRow)=>!v ? (r.issues.length?"unknown (incomplete)":"not modeled") : [
    v.state==="assigned" ? String(v.value) : v.state, v.unit, v.type, v.detail,
    v.declaration ? "Declared: "+v.declaration : "", v.assignment ? "Assigned: "+v.assignment : ""].filter(Boolean).join(" · ");
  const cell=(s:string|HTMLElement)=>h("td",{},s);
  const table=(headers:string[], body:HTMLElement[])=>h("div",{style:"overflow:auto"},h("table",{},h("thead",{},h("tr",{},...headers.map(t=>h("th",{},t)))),h("tbody",{},...body)));
  const drawCompare=()=>{
    const picked=rows.filter(r=>selected.has(r.note.path));
    const names=[...new Set(picked.flatMap(r=>[...r.values.keys()]))].sort();
    const visible=field.value ? [field.value] : names.slice(0,40);
    const out:HTMLElement[]=[h("h3",{},"Selected parts ("+picked.length+"/20)"),
      h("p",{class:"mut"},"Compare values with their declared types, units and sources. Same name alone does not establish equivalence.")];
    if(picked.length){
      out.push(h("button",{onclick:()=>{selected.clear();docs.clear();drawResults();drawCompare();}},"Clear selection"),
        h("button",{onclick:()=>epDownloadRefresh(epRefreshPackage(picked,ix,docs))},"Export private AI refresh request"));
      if (!field.value && names.length>40) out.push(h("p",{class:"mut"},"Showing first 40 parameters. Choose a parameter to inspect others; export includes all."));
      out.push(table(["Part / revision",...visible],picked.map(r=>h("tr",{},cell(title(r)),...visible.map(f=>cell(describe(r.values.get(f),r)))))));
      out.push(h("h4",{},"Select document references for refresh"),h("p",{class:"mut"},"The export contains selected references, not file bytes. Attach authorized files from their mapped roots separately."));
      for(const r of picked){
        const refs=extRefsOf(r.note.body);
        out.push(h("details",{open:true},h("summary",{},title(r)+" · "+refs.length+" references"),
          ...refs.map(({ref},i)=>{const k=JSON.stringify([r.note.path,i]);return h("label",{style:"display:block"},h("input",{type:"checkbox",checked:docs.has(k),onchange:(e:Event)=>{if((e.target as HTMLInputElement).checked)docs.add(k);else docs.delete(k);}}),ref.kind+" · "+ref.root+"/"+ref.file+(ref.rev?" · "+ref.rev:""));})));
      }
    }
    compare.replaceChildren(...out);
  };
  const drawResults=()=>{
    const q=query.value.trim().toLowerCase(), f=field.value, k=numeric.value, vq=valueQuery.value.trim().toLowerCase();
    min.disabled=max.disabled=!k; state.disabled=!f;
    const boundsInvalid=!!k && (min.validity.badInput || max.validity.badInput || (!!min.value&&!!max.value&&Number(min.value)>Number(max.value)));
    const hits=boundsInvalid?[]:rows.filter(r=>{
      if(q && ![r.note.title,r.note.path,r.note.id,r.note.uid,r.note.meta.partNumber,r.note.meta.revision].join(" ").toLowerCase().includes(q))return false;
      if(ancestor.value&&!r.ancestors.has(ancestor.value))return false;
      if(f){const v=r.values.get(f);const s=v?.state??(r.issues.length?"unsupported":"not modeled");if(state.value?s!==state.value:!v)return false;}
      if(vq){const values=f?[r.values.get(f)]:[...r.values.values()];if(!values.some(v=>v?.state==="assigned"&&String(v.value).toLowerCase().includes(vq)))return false;}
      if(k){const v=[...r.values.values()].find(v=>epNumericKey(v)===k);if(!v||v.state!=="assigned"||typeof v.value!=="number"||r.issues.length)return false;if(min.value&&v.value<Number(min.value))return false;if(max.value&&v.value>Number(max.value))return false;}
      return true;
    });
    const pages=Math.max(1,Math.ceil(hits.length/50));page=Math.min(page,pages-1);
    results.replaceChildren(h("p",{},boundsInvalid?"Invalid numeric range":hits.length+" of "+rows.length+" concrete definitions · page "+(page+1)+"/"+pages),
      table(["Select","Part / revision","Parameter information","Review"],hits.slice(page*50,(page+1)*50).map(r=>h("tr",{},cell(h("input",{type:"checkbox","aria-label":"Select "+title(r),checked:selected.has(r.note.path),disabled:!selected.has(r.note.path)&&selected.size>=20,onchange:(e:Event)=>{if((e.target as HTMLInputElement).checked)selected.add(r.note.path);else {selected.delete(r.note.path);for(const d of [...docs])if(JSON.parse(d)[0]===r.note.path)docs.delete(d);}drawResults();drawCompare();}})),cell(h("button",{onclick:()=>open(r.note.path)},title(r))),cell(f?describe(r.values.get(f),r):k?describe([...r.values.values()].find(v=>epNumericKey(v)===k),r):r.values.size+" modeled · "+[...r.values.values()].filter(v=>v.state==="assigned").length+" assigned"),cell(r.issues.join("; ")||"—")))),
      h("button",{disabled:page===0,onclick:()=>{page--;drawResults();}},"Previous"),h("button",{disabled:page+1===pages,onclick:()=>{page++;drawResults();}},"Next"));
  };
  for(const el of [query,ancestor,field,state,valueQuery,numeric,min,max])el.addEventListener(el===query||el===valueQuery||el===min||el===max?"input":"change",()=>{page=0;drawResults();drawCompare();});
  root.append(h("div",{class:"row",style:"flex-wrap:wrap"},query,ancestor,field,state,valueQuery),h("div",{class:"row",style:"flex-wrap:wrap"},numeric,min,max),results,compare);
  drawResults();drawCompare();return root;
}
