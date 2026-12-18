import test from "node:test";
import assert from "node:assert/strict";
import {engineeringModelReview} from "../src/engineering_model_review.ts";
const note=(body:string)=>"## SysML v2\n\x60\x60\x60sysml\npackage P { part def Controller { "+body+" } }\n\x60\x60\x60\n";
test("project usage and relationship changes separately without generating model text",()=>{
 const base=note("part p : A; satisfy requirement R by p;"),first=note("part p : B; satisfy requirement R by p;"),second=note("part p : A; satisfy requirement R by p; allocate A to B;");
 const r=engineeringModelReview(base,first,second);
 assert.ok(r.rows.some(x=>x.key.includes("usage part p")&&x.state==="first-only"));
 assert.ok(r.rows.some(x=>x.key.includes("allocate")&&x.state==="second-only"));
 assert.ok(r.rows.every(x=>x.protected));
});
test("duplicate projected members and incomplete authoritative block require review",()=>{
 const base=note("part p : A;"), duplicate=note("part p : A; part p : B;");
 assert.ok(engineeringModelReview(base,duplicate,base).issues.some(x=>x.includes("Ambiguous projected member")));
 assert.ok(engineeringModelReview(base,"## SysML v2\n\x60\x60\x60sysml\npart def P {}",base).issues.some(x=>x.includes("incomplete")));
});
