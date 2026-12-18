/* Approved property binding pilot (SVC-03). Lists are contract-tested
 * against governance/schemas/properties.json. No draft dictionary authorization. */
export const PROPERTY_ENUMS: Record<string, string[]> = {
  level: ["product", "assembly", "part"],
  objectType: ["Product", "Assembly", "Part"],
  partCategory: ["Charger", "BMID", "Kit", "Electronics", "Electrical", "Interconnects", "Mechanical", "Hardware", "Thermal", "Materials", "Identification", "Review"],
  controlMethod: ["specification", "revision", "review"],
  makeBuy: ["make", "buy", "other"],
  sourcing: ["designed", "standard hardware", "OTS"],
  businessLine: ["IPC", "GSE", "MHE", "BMID", "PD", "RV", "PT"],
};

export type PropertyKind="enum"|"text"|"token"|"date"|"url";
export interface PropertyRule {kind:PropertyKind;scope:"part"|"master"|"part-or-element"|"eco";required?:boolean;dedicated?:boolean}
export const PROPERTY_RULES:Record<string,PropertyRule>={
 level:{kind:"enum",scope:"part"},sourcing:{kind:"enum",scope:"part"},makeBuy:{kind:"enum",scope:"part"},
 businessLine:{kind:"enum",scope:"part-or-element"},objectType:{kind:"enum",scope:"master"},
 partCategory:{kind:"enum",scope:"master"},controlMethod:{kind:"enum",scope:"master",required:true,dedicated:true},
 reason:{kind:"text",scope:"eco",required:true},owner:{kind:"token",scope:"eco",required:true},
 ecrDate:{kind:"date",scope:"eco",required:true},jiraUrl:{kind:"url",scope:"eco",required:true},
 jiraKey:{kind:"token",scope:"eco",required:true},branch:{kind:"text",scope:"eco"}
};
export type PropertyRead={state:"not_recorded"|"present"|"legacy"|"unsupported";raw:unknown};
export function propertyRead(key:string,raw:unknown):PropertyRead{
 if(!Object.hasOwn(PROPERTY_RULES,key))return {state:"unsupported",raw};
 if(raw===undefined||raw===null||raw==="")return {state:"not_recorded",raw};
 return {state:propertyValidate(key,raw)?"legacy":"present",raw};
}
export function propertyValidate(key:string,value:unknown):string|null{
 const rule=Object.hasOwn(PROPERTY_RULES,key)?PROPERTY_RULES[key]:undefined;
 if(!rule)return "Unsupported property: "+key;
 if(typeof value!=="string")return key+" must be a string; no implicit conversion";
 if(!value.trim())return rule.required?key+" is required":value===""?null:key+" must not contain only whitespace";
 if(value!==value.trim()||/[\r\n\x00-\x1f]/.test(value))return key+" must be a single trimmed value";
 if(rule.kind==="enum"&&!PROPERTY_ENUMS[key]?.includes(value))return '"'+value+'" is not a '+key+" value. Allowed: "+PROPERTY_ENUMS[key]?.join(", ")+".";
 if(rule.kind==="token"&&/\s/.test(value))return key+" must not contain spaces";
 if(rule.kind==="date"){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return key+" must be YYYY-MM-dd";
  const d=new Date(value+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)return key+" must be a real calendar date (YYYY-MM-dd)";
 }
 if(rule.kind==="url"){try{const u=new URL(value);if(!["http:","https:"].includes(u.protocol)||!u.hostname||/\s/.test(value)||u.username||u.password)return key+" must be a valid HTTP(S) URL";}catch{return key+" must be a valid HTTP(S) URL";}}
 return null;
}
export function propertyOptions(key:string,raw:unknown):Array<{value:string;label:string}>{
 const vals=Object.hasOwn(PROPERTY_ENUMS,key)?PROPERTY_ENUMS[key]!:[],out=[{value:"",label:"(not set)"},...vals.map(value=>({value,label:value}))];
 if(typeof raw==="string"&&raw&&!vals.includes(raw))out.push({value:raw,label:raw+" (legacy — preserved)"});
 return out;
}
export function propertyCategoryError(objectType:string,category:string):string|null{
 const product=["Charger","BMID","Kit"].includes(category);
 return !objectType||!category||(category!=="Review"&&(objectType==="Product")!==product)?"Select a compatible object type and part category (or Review).":null;
}
export function propertyFrontmatterError(text:string,key:string):string|null{
 const m=/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text.replace(/\r\n/g,"\n"));if(!m)return "No editable front matter.";
 const rows=m[1]!.split("\n"),hits=rows.map((line,i)=>line.startsWith(key+":")?i:-1).filter(i=>i>=0);
 if(hits.length>1)return "Duplicate property "+key+"; resolve in the source first.";
 if(hits.length){const at=hits[0]!,value=rows[at]!.slice(key.length+1).trim();if(/^[>|\[\{&*!]/.test(value)||/^\s+\S/.test(rows[at+1]??""))return "Complex property "+key+"; review source first.";}
 return null;
}
