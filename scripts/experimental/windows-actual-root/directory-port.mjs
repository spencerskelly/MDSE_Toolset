// Existing-root candidate adapter. It does not discover/load native modules,
// infer trust from a root observation, enroll a vault or grant write authority.
// Only a separately trusted host may eventually supply the independently pinned
// root and loaded artifact. This candidate is not in operational packages.
import fs from "node:fs";
import path from "node:path";
export function bindCandidateDirectoryPort({addon,root,expectedRootIdentity}){
 if(process.platform!=="win32"||process.arch!=="x64"||Number(process.versions.napi??0)<8)throw Error("Unsupported native candidate host");
 if(addon?.info?.()!=="mdse-existing-root-directory-candidate/1"||
    typeof addon.bindRoot!=="function"||typeof addon.flushDirectory!=="function"||typeof addon.registerCreatedDirectory!=="function")
  throw Error("Existing-root candidate contract required");
 if(typeof root!=="string"||!path.isAbsolute(root)||path.normalize(root)!==root||fs.realpathSync.native(root)!==root||
    !/^[a-f0-9]{16}:[a-f0-9]{32}$/.test(expectedRootIdentity??""))throw Error("Canonical root and independent native identity pin required");
 const token=addon.bindRoot(root,expectedRootIdentity);
 const relative=p=>{
  if(typeof p!=="string"||!path.isAbsolute(p)||path.normalize(p)!==p)throw Error("Canonical directory path required");
  const rel=path.relative(root,p);
  if(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep)||path.join(root,rel)!==p)throw Error("Directory outside exact bound root");
  return rel.split(path.sep).join("/")||".";
 };
 const call=(fn,p)=>{try{fn(token,relative(p));}catch(e){throw Object.assign(Error("Native candidate directory refused"),{code:"MDSE_NATIVE_REFUSED",cause:e});}};
 return Object.freeze({canonicalRoot:root,registerCreatedDirectory:p=>call(addon.registerCreatedDirectory,p),flushDirectory:p=>call(addon.flushDirectory,p)});
}
