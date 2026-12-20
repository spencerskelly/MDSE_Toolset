// Explicit private pilot entrypoint. No registry/env/vault discovery, no installer,
// no distribution authorization. The calling IT-controlled process must establish
// installation ACL, publisher authority, supported storage and workspace enrollment.
import fs from "node:fs";
import path from "node:path";
import {createHash,verify} from "node:crypto";
import {createRequire} from "node:module";
import {inspectProviderCandidate} from "../../windows-provider-diagnostic.mjs";
import {createDesktopDirectoryHost} from "../../../tools/core/src/workspace_coordination.ts";
import {bindCandidateDirectoryPort} from "./directory-port.mjs";
const digest=b=>createHash("sha256").update(b).digest("hex");
const hex=(x,n)=>typeof x==="string"&&new RegExp("^[a-f0-9]{"+n+"}$").test(x);
const exact=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).sort().join(",")===keys.split(",").sort().join(",");
const need=(ok,message)=>{if(!ok)throw Error(message);};
const stamp=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.nlink].join(":");
const iso=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;

// Independently provisioned expected digest and public key; no self-approval.
// Pure policy checks also run on non-Windows build hosts.
export function verifyDesktopPilotBinding({bindingBytes,bindingSignature,bindingPolicy,artifact,now}){
 need(bindingPolicy?.purpose==="desktop-pilot-only"&&bindingPolicy.publicKey?.type==="public"&&bindingPolicy.publicKey.asymmetricKeyType==="ed25519"&&hex(bindingPolicy.manifestSha256,64),"Independent desktop pilot policy required");
 need(Buffer.isBuffer(bindingBytes)&&bindingBytes.length>0&&bindingBytes.length<=16384&&Buffer.isBuffer(bindingSignature)&&bindingSignature.length===64,"Invalid pilot binding bytes");
 need(digest(bindingBytes)===bindingPolicy.manifestSha256&&verify(null,bindingBytes,bindingPolicy.publicKey,bindingSignature),"Pilot binding signature or independent pin mismatch");
 const m=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bindingBytes));
 need(exact(m,"schema,purpose,release,sourceCommit,artifactSha256,issuedAt,expiresAt,bindings")&&Buffer.from(JSON.stringify(m)).equals(bindingBytes),"Noncanonical pilot binding");
 need(m.schema==="mdse-desktop-pilot-binding/1"&&m.purpose==="desktop-pilot-only"&&artifact&&m.release===artifact.release&&m.sourceCommit===artifact.sourceCommit&&m.artifactSha256===artifact.sha256,"Pilot artifact binding mismatch");
 need(now instanceof Date&&Number.isFinite(now.getTime())&&iso(m.issuedAt)&&iso(m.expiresAt)&&Date.parse(m.expiresAt)>Date.parse(m.issuedAt)&&Date.parse(m.expiresAt)-Date.parse(m.issuedAt)<=7*86400000&&now.getTime()>=Date.parse(m.issuedAt)&&now.getTime()<Date.parse(m.expiresAt),"Expired or invalid pilot window");
 need(Array.isArray(m.bindings)&&m.bindings.length>=1&&m.bindings.length<=2,"Invalid pilot root inventory");
 const seen=new Set();
 for(const b of m.bindings){
  need(exact(b,"scope,root,rootIdentity")&&["vault","redline-output"].includes(b.scope)&&!seen.has(b.scope)&&typeof b.root==="string"&&b.root.length<=4096&&/^[A-Z]:\\[^\x00-\x1f]+$/.test(b.root)&&/^[a-f0-9]{16}:[a-f0-9]{32}$/.test(b.rootIdentity),"Invalid or duplicate pilot root binding");
  seen.add(b.scope);
 }
 need(seen.has("vault"),"Pilot vault binding required");
 return Object.freeze({...m,bindings:Object.freeze(m.bindings.map(b=>Object.freeze({...b})))});
}

// The callback is an external trust boundary, not a boolean read from config.
// A fixture callback is NOT IT evidence. The artifact stays outside the vault.
// A JS check cannot eliminate loader races; approved installation ACLs are
// mandatory. This module is never called by ordinary public application builds.
export function activateWindowsDesktopPilot({installationRoot,manifestBytes,signature,policy,bindingBytes,bindingSignature,bindingPolicy,assertTrustedInstallation,expectedVaultRoot,now=new Date()}){
 need(typeof assertTrustedInstallation==="function","IT installation and enrollment trust callback required");
 const inspect=()=>inspectProviderCandidate({installationRoot,manifestBytes,signature,policy});
 const result=inspect();
 need(result.integrityVerified&&result.hostCompatible,"Native pilot artifact held: "+result.holds[0]);
 const binding=verifyDesktopPilotBinding({bindingBytes,bindingSignature,bindingPolicy,artifact:result.artifact,now});
 need(binding.bindings.find(b=>b.scope==="vault")?.root===expectedVaultRoot,"Pilot vault does not match actual desktop root");
 const file=path.join(installationRoot,"mdse_directory_provider.node");
 const roots=binding.bindings.map(b=>b.root);
 for(const root of roots){
  need(fs.realpathSync.native(root)===root,"Pilot root is not canonical");
  const overlaps=(a,b)=>{const r=path.relative(a,b);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
  need(!overlaps(root,installationRoot)&&!overlaps(installationRoot,root),"Native installation and pilot data roots must be separate");
 }
 const witness=()=>stamp(fs.lstatSync(file,{bigint:true}));
 const before=witness();
 const trustContext=Object.freeze({installationRoot,artifact:Object.freeze({...result.artifact}),binding,expectedVaultRoot});
 need(assertTrustedInstallation(trustContext)===undefined,"Trust callback must complete synchronously or throw");
 need(inspect().integrityVerified&&witness()===before,"Native candidate changed before load");
 const addon=createRequire(import.meta.url)(file);
 need(inspect().integrityVerified&&witness()===before,"Native candidate changed during load");
 need(assertTrustedInstallation(trustContext)===undefined,"Trust callback must complete synchronously or throw");
 const host=createDesktopDirectoryHost(fs,path,binding.bindings.map(b=>({scope:b.scope,port:bindCandidateDirectoryPort({addon,root:b.root,expectedRootIdentity:b.rootIdentity})})));
 // Prove all bound roots currently accept the directory operation; no writes.
 for(const b of binding.bindings)host.portFor(b.root,b.scope).flushDirectory(b.root);
 // Expiration is checked on every port operation, including a retained port.
 const ports=new Map();
 const guard=()=>{need(Date.now()<Date.parse(binding.expiresAt),"Desktop pilot binding expired; restart after review");};
 for(const b of binding.bindings){
  const p=host.portFor(b.root,b.scope);
  ports.set(b.scope,Object.freeze({canonicalRoot:p.canonicalRoot,flushDirectory(dir){guard();p.flushDirectory(dir);},registerCreatedDirectory(dir){guard();p.registerCreatedDirectory(dir);}}));
 }
 return Object.freeze({portFor(root,scope){guard();host.portFor(root,scope);return ports.get(scope);}});
}

// Private entrypoint wrapper for the actual Obsidian plugin class. The trusted
// caller supplies activate(root); ordinary plugin classes never discover it.
// Hold on any activation problem, but permit the normal read-only UI to load.
export function withDesktopPilotHost(Plugin,activate,onHold=()=>{}){
 need(typeof Plugin==="function"&&typeof activate==="function"&&typeof onHold==="function","Explicit desktop entrypoint required");
 return class MdseDesktopPilot extends Plugin{
  async onload(){
   try{
    const root=this.app.vault.adapter.getBasePath();
    const host=await activate(root);
    need(host&&typeof host.portFor==="function","Desktop pilot activation missing host");
    need(host.portFor(root,"vault")?.canonicalRoot===root,"Desktop pilot activation returned wrong vault");
    this.desktopDirectoryHost=host;
   }catch(e){this.desktopDirectoryHost=undefined;onHold("Desktop pilot activation held");}
   return super.onload();
  }
 };
}
