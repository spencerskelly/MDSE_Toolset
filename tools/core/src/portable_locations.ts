// Shared location-map reader. The map is context, not authorization or filesystem identity.
const locationNorm=(p:string)=>p.normalize("NFKC").toLowerCase();
const locationRootId=(id:unknown):id is string=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);
const locationDevice=/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
/** Lexical Windows checks only. Physical identity, reparse points, synced volumes, permissions and durability require independent host checks. */
export function portableLocationPath(raw:string):string{
 if(typeof raw!=="string"||raw.length>1024)throw Error("Invalid mapped folder");
 const p=raw.replace(/\\+$/,""), normalized=p.normalize("NFKC");
 for(const candidate of [p,normalized]){
  if(!/^(?:[A-Za-z]:\\[^\\:]+|\\\\[^\\:]+\\[^\\:]+)(?:\\[^\\:]+)*$/.test(candidate)||/[\x00-\x1f\x7f<>|?*"\/]/.test(candidate)||
   candidate.split("\\").filter(Boolean).some(q=>q==="."||q===".."||/[. ]$/.test(q)||locationDevice.test(q)||/~[0-9]+(?:\.|$)/i.test(q)))throw Error("Invalid mapped folder");
 }
 return p;
}
/** All declared roots must be disjoint, even when a consumer requests only one. */
export function validatePortableLocationRoots(roots:readonly {id:unknown;effectivePath:unknown}[]):Map<string,string>{
 if(!Array.isArray(roots)||roots.length>100)throw Error("Invalid location map roots");
 const mapped=new Map<string,string>(),seen=new Set<string>();
 for(const r of roots){
  if(!r||!locationRootId(r.id)||seen.has(locationNorm(r.id))||typeof r.effectivePath!=="string")throw Error("Invalid or duplicate location map root");
  seen.add(locationNorm(r.id));
  let p:string;
  try{p=portableLocationPath(r.effectivePath);}catch{throw Error("Invalid mapped folder: "+r.id);}
  const k=locationNorm(p);
  for(const [other,value] of mapped){const v=locationNorm(value);if(k===v||k.startsWith(v+"\\")||v.startsWith(k+"\\"))throw Error("Overlapping mapped roots: "+other+" / "+r.id);}
  mapped.set(r.id,p);
 }
 return mapped;
}
export const PORTABLE_DOCUMENT_ROOTS = {drawings:"drawing",datasheets:"datasheet",redlines:"drawing",documents:"document","design-files":"document",validation:"document",regulations:"document",sourcing:"document","source-archive":"document"} as const;
/** Optional roots are not enabled by default. Their identifiers are reserved for their intended purpose. */
export const PORTABLE_OPTIONAL_DOCUMENT_ROOTS = {"pdm-drawings":"drawing","pdm-design":"document"} as const;
export const PORTABLE_AI_ROOTS = ["ai-operations","ai-evidence","ai-work"] as const;
export function portableProposalRoot(id:string):boolean{return (PORTABLE_AI_ROOTS as readonly string[]).includes(locationNorm(id));}
export function portableDocumentRootAllowed(id:string):boolean{
 if(!locationRootId(id))return false;
 const k=locationNorm(id);
 return !portableProposalRoot(id)&&!["vault","work","intake","backups","capture-inbox"].includes(k);
}
export function portableDocumentRootIds(input:unknown,vaultUid:string):string[]{
 const mapped=allPortableLocations(input,vaultUid);
 return [...Object.keys(PORTABLE_DOCUMENT_ROOTS),...Object.keys(PORTABLE_OPTIONAL_DOCUMENT_ROOTS).filter(id=>mapped.has(id))];
}
function allPortableLocations(input:unknown,vaultUid:string):Map<string,string>{
 if(!input||typeof input!=="object")throw Error("Location map required");
 const m=input as {schema?:unknown;vaultUid?:unknown;roots?:unknown};
 if(m.schema!=="mdse-portable-locations/1"||!/^\d{17}[a-z-]{13}$/.test(vaultUid)||m.vaultUid!==vaultUid||!Array.isArray(m.roots))throw Error("Location map does not belong to selected initialized vault");
 const mapped=validatePortableLocationRoots(m.roots);
 if(!mapped.has("vault"))throw Error("Missing location map root: vault");
 return mapped;
}
/** AI proposal roots are never engineering evidence selection roots. The map grants no writes. */
export function portableLocationMap(input:unknown,vaultUid:string,required:readonly string[]):Map<string,string>{
 const mapped=allPortableLocations(input,vaultUid),accepted=new Map<string,string>();
 for(const id of new Set(required)){
  if(id!=="capture-inbox"&&!portableDocumentRootAllowed(id))throw Error("Root is not an engineering document or capture location: "+id);
  const p=mapped.get(id);if(!p)throw Error("Missing location map root: "+id);
  accepted.set(id,p);
 }
 return accepted;
}
/** Desktop also checks the recorded vault path; an old relocation map must be regenerated. */
export function desktopMappedLocations(input:unknown,vaultUid:string,actualVaultPath:string,required:readonly string[]):Map<string,string>{
 const mapped=portableLocationMap(input,vaultUid,required);
 const raw=allPortableLocations(input,vaultUid).get("vault")!;
 if(locationNorm(raw)!==locationNorm(portableLocationPath(actualVaultPath.replace(/\//g,"\\"))))throw Error("Location map vault folder differs from the open vault; update the map after relocation.");
 return mapped;
}
/** Do not silently retain a legacy custom root that aliases any declared root, including proposal storage.
 * An empty custom mapping stays unconfigured; resolving a conflict requires human review. */
export function validateRetainedDocumentRoots(input:unknown,vaultUid:string,retained:readonly {name:string;path:string}[]):void{
 const all=allPortableLocations(input,vaultUid);
 const entries=[...all].map(([id,effectivePath])=>({id,effectivePath}));
 for(const r of retained){
  if(!portableDocumentRootAllowed(r.name))throw Error("Reserved document root: "+r.name);
  if(r.path)entries.push({id:r.name,effectivePath:r.path});
 }
 validatePortableLocationRoots(entries);
}
