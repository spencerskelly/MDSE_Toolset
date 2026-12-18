/* Static route and gap consistency check only. Not a runtime guard or acceptance. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const root=new URL("../",import.meta.url);
const reg=JSON.parse(readFileSync(new URL("testing/acceptance/application-write-paths.json",root),"utf8"));
const ac=JSON.parse(readFileSync(new URL("testing/acceptance/register.json",root),"utf8"));
assert.equal(reg.schema,1);
for(const k of ["reviewedCommit","priorReviewedCommit","artifactCommit"])assert.match(reg[k],/^[a-f0-9]{40}$/);
assert.equal(reg.qualification,"not-qualified");
const gateIds=new Set(ac.rows.map(r=>r.id)),gapIds=new Set(),ids=new Set(),components=new Set(),domains=new Set(),used=new Set();
for(const g of reg.gaps){
 assert.match(g.id,/^IG-\d{2}$/);assert(!gapIds.has(g.id));gapIds.add(g.id);
 assert(["P0","P1"].includes(g.priority));assert.equal(g.status,"open");
 assert(g.area&&g.next&&g.exit&&g.gates.length);for(const a of g.gates)assert(gateIds.has(a),"Unknown acceptance gate "+a);
}
for(const r of reg.routes){
 assert.match(r.id,/^[A-Z]{2}-[0-9]{2}$/);assert(!ids.has(r.id),"Duplicate route "+r.id);ids.add(r.id);
 assert.match(r.source,/^(?:tools\/(?:core|workbench|testbench|importer|bootstrap)\/src\/[A-Za-z0-9_.-]+|scripts\/isolated-stage-host\.mjs)$/);
 assert.equal(typeof r.anchor,"string");assert(r.anchor.length>5);
 const text=readFileSync(new URL(r.source,root),"utf8");
 assert(text.includes(r.anchor),"Reviewed write boundary missing or renamed: "+r.id+" "+r.source);
 assert(r.observed&&r.target&&r.disposition);
 assert(["integrated","partial","gated-direct","local-only","review-only","legacy-only","core-only","private-host"].includes(r.status));
 assert.equal(r.acceptance,"pending");assert(r.gaps.length);
 for(const g of r.gaps){assert(gapIds.has(g),"Unknown gap "+g);used.add(g);}
 components.add(r.component);domains.add(r.domain);
}
for(const c of ["Core","Importer","Workbench","Testbench","Git","Bootstrap"])assert(components.has(c),"Missing component "+c);
for(const d of ["engineering","control","local-draft","generated","scratch","git"])assert(domains.has(d),"Missing domain "+d);
for(const g of reg.gaps)if(!used.has(g.id))assert(["IG-12"].includes(g.id),"Unmapped gap "+g.id);
console.log("Verified "+ids.size+" reviewed route anchors and "+gapIds.size+" open gap references; not qualification.");
