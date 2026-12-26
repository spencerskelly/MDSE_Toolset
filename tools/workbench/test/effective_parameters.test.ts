import test from "node:test";
import assert from "node:assert/strict";
import { buildIndex } from "../src/index.ts";
import { buildEffectiveParameterIndex, epNumericKey, epRefreshPackage } from "../src/effective_parameters.ts";
import { buildConceptSeed } from "../../base-vault/src/concept_seed.ts";
const note=(key:string,lines:string[],parents:string[] = [],abstract=false,extra="",uid=key)=>["---","type: Object","id: "+key,"uid: "+uid,...(abstract?["abstract: true"]:["partNumber: 0001","revision: A"]), "---","# "+key,extra,"## SysML v2","","```sysml","package "+key+" {","    "+(abstract?"abstract ":"")+"part def "+key+(parents.length?" :> "+parents.join(", "):"")+" {",...lines.map(l=>"        "+l),"    }","}","```",""].join("\n");
const abs=note("A",["attribute rating : ScalarValues::Real [0..1]; // review unit: V"],[],true);
const concrete=note("B",["attribute :>> rating = 0; // review unit: V",'attribute local = "unclassified";','part nested {','    attribute hidden = 7;','}'],["A::A"]);
const index=(o:Record<string,string>)=>buildIndex(new Map(Object.entries(o)));
test("live abstract inheritance, local unclassified, zero, nested usage not a technical field",()=>{
 const e=buildEffectiveParameterIndex(index({"a.md":abs,"b.md":concrete}));
 assert.equal(e.rows.length,1); const b=e.rows[0]!;
 assert.deepEqual(b.issues,[]);assert.equal(b.values.get("rating")?.value,0);assert.equal(b.values.get("rating")?.declaration,"a.md");assert.equal(b.values.get("rating")?.assignment,"b.md");
 assert.ok(epNumericKey(b.values.get("rating")!));assert.equal(b.values.get("local")?.value,"unclassified");assert.equal(b.values.has("hidden"),false);
 const newer=buildEffectiveParameterIndex(index({"a.md":abs.replace("    }\n}","        attribute newExpectation : ScalarValues::Integer [0..1];\n    }\n}"),"b.md":concrete}));
 assert.equal(newer.rows[0]!.values.get("newExpectation")?.state,"unassigned");
 assert.equal(newer.rows[0]!.values.get("rating")?.value,0);
});
test("no silent override for contradictory inheritance or unit mismatches",()=>{
 const two=note("C",["attribute rating : ScalarValues::Real [0..1]; // review unit: V"],[],true);
 const d=note("D",[],["A::A","C::C"]);
 const e=buildEffectiveParameterIndex(index({"a.md":abs,"c.md":two,"d.md":d,"b.md":concrete.replace("rating = 0; // review unit: V","rating = 0; // review unit: A")}));
 assert.equal(e.all.get("d.md")?.values.get("rating")?.state,"conflict");
 assert.equal(e.all.get("b.md")?.values.get("rating")?.state,"conflict");
});
test("diamond same declaration preserved; missing parents and cycles held",()=>{
 const e=buildEffectiveParameterIndex(index({"a.md":abs,"b.md":note("B",[],["A::A"],true),"c.md":note("C",[],["A::A"],true),"d.md":note("D",[],["B::B","C::C"]),"e.md":note("E",["attribute x = 1;"],["Missing::M"]),"f.md":note("F",[],["G::G"]),"g.md":note("G",[],["F::F"])}));
 assert.equal(e.all.get("d.md")?.values.get("rating")?.state,"unassigned");assert.equal(e.all.get("e.md")?.values.get("x")?.state,"unsupported");
 assert.ok(e.all.get("f.md")?.issues.length);assert.ok(e.all.get("g.md")?.issues.length);
});
test("review package includes exact revision, live model hashes, selected references only",()=>{
 const ref="\n```mdse-file\nkind: datasheet\nroot: datasheets\nfile: example.pdf\nrev: A\nsha256: "+"a".repeat(64)+"\n```\n";
 const ix=index({"a.md":abs,"b.md":note("B",[],["A::A"],false,ref+ref.replace("example.pdf","other.pdf"))});
 const e=buildEffectiveParameterIndex(ix);const data:any=epRefreshPackage(e.rows,ix,new Set([JSON.stringify(["b.md",1])]));
 assert.equal(data.parts[0].uid,"B");assert.equal(data.parts[0].revision,"A");assert.equal(data.parts[0].selectedDocumentReferences.length,1);assert.equal(data.parts[0].selectedDocumentReferences[0].file,"other.pdf");assert.equal(data.currentAncestors[0].uid,"A");assert.equal(data.currentAncestors[0].modelSha256.length,64);
});
test("the full shipped abstract seed is recognizable and stays abstract",()=>{
 const seed=buildConceptSeed(process.cwd()+"/"),ix=index(Object.fromEntries(Object.entries(seed).filter(([p])=>p.endsWith(".md"))));
 const e=buildEffectiveParameterIndex(ix);assert.equal(e.rows.length,0);assert.equal(e.all.size,119);
 for(const r of e.all.values())assert.deepEqual(r.issues,[],r.note.title);
 assert.ok([...e.all.values()].some(r=>r.values.has("nominalResistance")));
});
