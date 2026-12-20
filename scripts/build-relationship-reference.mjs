#!/usr/bin/env node
// Generate a non-authoritative vault reference from the relationship registry.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
function render(catalog,registry){
  const byId=new Map(catalog.map(c=>[c.id,c]));
  const types=catalog.filter(c=>["definition","usage"].includes(c.kind)||registry.endpointIds.includes(c.id)||(/Usage/.test(c.metaclass??"")&&c.kind==="relationship"&&c.category==="language"));
  const filenames=new Map(types.map(c=>[c.id,"Relationships - "+c.name.replace(/[\\/:*?"<>|]/g,"-")+".md"]));
  if(new Set([...filenames.values()].map(s=>s.toLowerCase())).size!==filenames.size)throw Error("Duplicate filenames");
  const esc=s=>String(s??"").replace(/\|/g,"\\|").replace(/\r?\n/g," ");
  const link=id=>{if(!byId.has(id))throw Error("Unknown catalog ID "+id);return filenames.has(id)?`[${esc(byId.get(id).name)}](<${filenames.get(id)}>)`:esc(byId.get(id).name)};
  const target=ids=>ids.length>8?`${ids.length} candidate types (broad selector; exact pairs pending)` : ids.map(link).join(", ");
  const approved=r=>r.approval==="accepted"&&r.parser==="passed"&&r.emit===true;
  const table=(rules,side)=>rules.length?["| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |","|---|---|---|---|---|---|---|",...rules.map(r=>`| ${r.id} | ${target(r[side])} | ${esc(r.meaning)} | \`${esc(r.syntax).replace(/`/g,"'")}\` | ${esc(r.owner)}; ${esc(r.checks.join("; "))} | ${esc(r.ref)} | ${approved(r)?"Accepted":`Candidate; ${esc(r.status)}`} |`)].join("\n"):"No entries in this section yet. This is not a prohibition.";
  const files={};
  const notices="> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.\n";
  for(const c of types){
    const outgoing=registry.rules.filter(r=>r.source.includes(c.id)),incoming=registry.rules.filter(r=>r.target.includes(c.id));
    const a=outgoing.filter(approved),b=incoming.filter(approved),x=outgoing.filter(r=>!approved(r)),y=incoming.filter(r=>!approved(r));
    files[filenames.get(c.id)]=`---\ntype: Language Relationship Reference\nid: relationship-reference-${c.id}\ngenerated: true\nstatus: ${a.length+b.length?"Reference":"Draft"}\n---\n# Relationships — ${c.name}\n\n${notices}\n[Relationship index](<Relationship Index.md>) · [Language definition](<../${c.name.replace(/[\\/:*?"<>|]/g,"-")}.md>)\n\nMetaclass: \`${c.metaclass}\`. ${c.description}\n\n## Accepted relationships — outgoing\n\n${table(a,"target")}\n\n## Accepted relationships — incoming\n\n${table(b,"source")}\n\n## Candidates under review — outgoing\n\n${table(x,"target")}\n\n## Candidates under review — incoming\n\n${table(y,"source")}\n\n## How to use\n\nOutgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.\n\nReferences: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: \`${registry.schema}\`. Regenerate from the registry with \`npm run relationships:write\` in the toolset repository.\n`;
  }
  files["Relationship Index.md"]=`---\ntype: Language Relationship Index\nid: relationship-reference-index\ngenerated: true\nstatus: Draft\n---\n# SysML v2 relationship reference\n\n${notices}\nStart with the element type (definition or usage) and review both directions. Accepted and review-only rules are separated. The tool must validate the actual context before creation. These notes are in the system reference folder, not the engineering model.\n\n${types.length} element-type notes; ${registry.rules.length} candidate/accepted rule patterns; ${registry.rules.filter(approved).length} accepted for emission. Types outside the current matrix have explicit empty sections; they are not forbidden.\n\n| Element type | Accepted outgoing / incoming | Candidate outgoing / incoming |\n|---|---|---|\n${types.map(c=>{const a=registry.rules.filter(r=>r.source.includes(c.id)),b=registry.rules.filter(r=>r.target.includes(c.id));return `| ${link(c.id)} | ${a.filter(approved).length} / ${b.filter(approved).length} | ${a.filter(r=>!approved(r)).length} / ${b.filter(r=>!approved(r)).length} |`}).join("\n")}\n\n[SysML v2 language index](<../SysML v2 Language.md>)\n\nGenerated from \`governance/language/relationship-matrix-review-01.json\` and \`catalog.json\`. Never edit this projection. Registry schema: \`${registry.schema}\`.\n`;
  return files;
}
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const dir=path.join(root,"governance/language");
const out=path.join(dir,"relationship-reference");
const files=render(JSON.parse(fs.readFileSync(path.join(dir,"catalog.json"),"utf8")),JSON.parse(fs.readFileSync(path.join(dir,"relationship-matrix-review-01.json"),"utf8")));
if(process.argv.includes("--write")){
 fs.mkdirSync(out,{recursive:true});
 for(const f of fs.readdirSync(out)){if(!Object.hasOwn(files,f)&&f.endsWith(".md"))fs.unlinkSync(path.join(out,f));}
 for(const [f,t] of Object.entries(files))fs.writeFileSync(path.join(out,f),t);
}else{
 const have=fs.existsSync(out)?fs.readdirSync(out):[];
 const bad=Object.keys(files).filter(f=>!have.includes(f)||fs.readFileSync(path.join(out,f),"utf8")!==files[f]).concat(have.filter(f=>!Object.hasOwn(files,f)));
 if(bad.length){console.error("Relationship reference out of date: "+bad.join(", "));process.exit(1);}
}
console.log("Relationship reference: "+Object.keys(files).length+" notes");
