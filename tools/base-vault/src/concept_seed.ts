/* Generic catalog only. The frozen key -> UID/ID mapping is explicitly maintained, never generated at runtime from order. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
interface Feature {name:string;kind:"attribute"|"action";type?:string;unit?:string;multiplicity:"0..1"}
interface Concept {key:string;folder:string;parents:string[];description:string;features:Feature[]}
interface Identity {key:string;id:string;uid:string}
export const CONCEPT_REGISTRY = "99_System/03_Schemas/abstract-concept-registry.json";
export function buildConceptSeed(root:string):Record<string,string>{
 const catalog=JSON.parse(readFileSync(join(root,"governance/concepts/candidate.json"),"utf8")) as {schemaVersion:string;status:string;concepts:Concept[]};
 const ids=JSON.parse(readFileSync(join(root,"governance/concepts/identities.json"),"utf8")) as {schemaVersion:string;identities:Identity[]};
 const profile=JSON.parse(readFileSync(join(root,"governance/schemas/workspace-layout.0.2.candidate.json"),"utf8"));
 if(catalog.schemaVersion!=="mdse-concept-catalog/0.2"||catalog.status!=="review-candidate"||ids.schemaVersion!=="mdse-concept-identities/1")throw Error("Unsupported concept seed schema");
 const folders=new Set<string>();
 for(const [group,children] of Object.entries(profile.engineeringFolders["0_Concepts"]) as [string,string[]][]){folders.add("0_Concepts/"+group);for(const child of children)folders.add("0_Concepts/"+group+"/"+child);}
 const ident=/^[A-Za-z][A-Za-z0-9_]*$/, byKey=new Map<string,Concept>(), idByKey=new Map<string,Identity>(), usedIds=new Set<string>(), usedUids=new Set<string>();
 for(const i of ids.identities){
  if(!ident.test(i.key)||idByKey.has(i.key)||!/^OBJ-\d{5}$/.test(i.id)||!/^\d{17}mdseconcept--$/.test(i.uid)||usedIds.has(i.id)||usedUids.has(i.uid))throw Error("Invalid concept identity allocation");
  idByKey.set(i.key,i);usedIds.add(i.id);usedUids.add(i.uid);
 }
 for(const c of catalog.concepts){
  if(!ident.test(c.key)||byKey.has(c.key)||!folders.has(c.folder)||!idByKey.has(c.key)||!c.description||/[\r\n]/.test(c.description)||!Array.isArray(c.parents)||new Set(c.parents).size!==c.parents.length||!Array.isArray(c.features))throw Error("Invalid concept definition");
  byKey.set(c.key,c);const names=new Set<string>();
  for(const f of c.features){
   if(!ident.test(f.name)||names.has(f.name)||f.multiplicity!=="0..1"||Object.keys(f).some(k=>!["name","kind","type","unit","multiplicity"].includes(k)))throw Error("Invalid concept feature");
   names.add(f.name);
   if(f.kind==="action"){if(f.type!==undefined||f.unit!==undefined)throw Error("Unexpected action type or unit");}
   else if(f.kind==="attribute"){
    if(f.type==="ScalarValues::String"){if(f.unit!==undefined)throw Error("String feature has unit");}
    else if(!["ScalarValues::Real","ScalarValues::Integer"].includes(f.type??"")||!f.unit||/[\r\n]/.test(f.unit))throw Error("Invalid numeric feature");
   }else throw Error("Unexpected feature kind");
  }
 }
 if(idByKey.size!==byKey.size)throw Error("Catalog identities do not match definitions; explicit retirement policy required");
 const effective=new Map<string,Array<Feature&{declaredBy:string}>>(), active=new Set<string>();
 function resolve(key:string):Array<Feature&{declaredBy:string}>{
  if(active.has(key))throw Error("Concept specialization cycle");
  if(effective.has(key))return effective.get(key)!;
  const c=byKey.get(key);if(!c)throw Error("Missing concept parent");active.add(key);
  const fields=new Map<string,Feature&{declaredBy:string}>();
  function add(f:Feature&{declaredBy:string}){const old=fields.get(f.name);if(old&&old.declaredBy!==f.declaredBy)throw Error("Ambiguous inherited feature");fields.set(f.name,f);}
  for(const p of c.parents)for(const f of resolve(p))add(f);
  for(const f of c.features)add({...f,declaredBy:key});
  active.delete(key);const r=[...fields.values()];effective.set(key,r);return r;
 }
 const symbol=(key:string)=>"MDSEConcept_"+key+"::"+key;
 const location=(c:Concept)=>c.folder+"/"+idByKey.get(c.key)!.id+".md";
 const files:Record<string,string>={}, registry=[];
 for(const c of catalog.concepts){
  const id=idByKey.get(c.key)!, path=location(c), pkg="MDSEConcept_"+c.key;
  const fields=resolve(c.key);
  const subtype=c.folder.includes("026_Firmware")?"firmware":/013_Digital|047_Digital/.test(c.folder)?"software":/043_Mechanical|024_Mechanical|033_Mechanical/.test(c.folder)?"mechanical":/044_Interface/.test(c.folder)?"interface":/011_Charger|012_Battery|021_ECU|022_PCBA|023_Electrical|032_Electrical|041_Electronic|042_Electrical|045_Wire|025_Cable|034_Wire/.test(c.folder)?"electrical":"part";
  const model=["package "+pkg+" {","    abstract part def "+c.key+(c.parents.length?" :> "+c.parents.map(symbol).join(", "):"")+" {",
   ...c.features.map(f=>f.kind==="action"?"        action "+f.name+" [0..1];":"        attribute "+f.name+" : "+f.type+" [0..1];"+(f.unit?" // review unit: "+f.unit:"")),
   "    }","}"].join("\n");
  files[path]=["---","type: Object","subtype: "+subtype,"id: "+id.id,"uid: "+id.uid,"status: Draft","tags: []","abstract: true","name: "+c.key,"sourceRole: authoritative-model","primarySymbol: "+symbol(c.key),
   ...(c.parents.length?["specializes: "+JSON.stringify(c.parents.map(p=>"[["+idByKey.get(p)!.id+"]]"))]:[]),"---","# "+c.key,"",c.description,"","Generic shipped draft. No values or physical topology are implied. Numeric units are review conventions, not verified quantity typing.","","## SysML v2","","```sysml",model,"```",""].join("\n");
  registry.push({...id,path,symbol:symbol(c.key),parents:c.parents,features:fields});
 }
 files[CONCEPT_REGISTRY]=JSON.stringify({schemaVersion:"mdse-concept-registry/1",catalogVersion:catalog.schemaVersion,status:"draft-seed",concepts:registry},null,2)+"\n";
 return files;
}
