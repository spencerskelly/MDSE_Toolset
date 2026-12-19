// Review-only pre-install diagnostic. No native load, write, network, or
// authority to enroll a root. This is NOT an installer or a publisher policy.
import fs from "node:fs";
import path from "node:path";
import {createHash,verify} from "node:crypto";

const fields=["arch","contractVersion","filename","minimumNapi","platform","purpose","release","schema","sha256","size","sourceCommit"].sort();
const sha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const commit=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const release=v=>typeof v==="string"&&/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(v);
const digest=b=>createHash("sha256").update(b).digest("hex");
const stamp=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.nlink].join(":");
function requireCheck(ok,code){if(!ok)throw Object.assign(Error(code),{diagnosticCode:code});}
function directoryWitness(root){
 requireCheck(typeof root==="string"&&path.isAbsolute(root)&&path.resolve(root)===root,"noncanonical-installation-path");
 requireCheck(fs.realpathSync.native(root)===root,"installation-path-alias");
 const stamps=[];
 for(let p=root;;p=path.dirname(p)){
  const st=fs.lstatSync(p,{bigint:true});
  requireCheck(st.isDirectory()&&!st.isSymbolicLink()&&st.ino!==0n,"unsafe-installation-ancestor");
  // Ancestor timestamps can change independently; pin identity, not activity.
  stamps.push(String(st.dev)+":"+String(st.ino));
  if(path.dirname(p)===p)break;
 }
 return stamps.join("/");
}
/**
 * policy is supplied independently by the reviewer, not read from the manifest,
 * candidate directory or vault. A caller-provided key is NOT proof of IT trust.
 * Reads arbitrary inert bytes as a file; never requires or executes a binary.
 */
export function inspectProviderCandidate({installationRoot,manifestBytes,signature,policy}){
 const result={schema:"mdse-provider-diagnostic/1",status:"held",checks:[],host:{platform:process.platform,arch:process.arch,napi:Number(process.versions.napi??0),electron:process.versions.electron??null},
  hostCompatible:false,integrityVerified:false,installationTrustVerified:false,publisherTrustVerified:false,nativeLoaded:false,authorizesWrite:false,productionQualified:false,
  holds:["IT publisher/trust policy not independently verified","Installation ACLs, supported storage and actual host enrollment not qualified","Native behavior and target persistence not qualified"]};
 try{
  requireCheck(policy?.purpose==="candidate-review-only"&&policy.publicKey?.type==="public"&&policy.publicKey.asymmetricKeyType==="ed25519","independent-review-policy-required");
  requireCheck(release(policy.release)&&commit(policy.sourceCommit)&&sha(policy.artifactSha256)&&policy.contractVersion===1,"invalid-expected-pins");
  requireCheck(Buffer.isBuffer(manifestBytes)&&manifestBytes.length>0&&manifestBytes.length<=8192&&Buffer.isBuffer(signature)&&signature.length===64,"invalid-manifest-input");
  requireCheck(verify(null,manifestBytes,policy.publicKey,signature),"manifest-signature-invalid");
  let m;
  try{m=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(manifestBytes));}catch{requireCheck(false,"manifest-json-invalid");}
  requireCheck(m&&typeof m==="object"&&!Array.isArray(m)&&JSON.stringify(Object.keys(m).sort())===JSON.stringify(fields),"manifest-fields-invalid");
  requireCheck(Buffer.from(JSON.stringify(m)).equals(manifestBytes),"manifest-representation-invalid");
  requireCheck(m.schema==="mdse-provider-candidate/1"&&m.purpose==="candidate-review-only","manifest-scope-invalid");
  requireCheck(m.release===policy.release&&m.sourceCommit===policy.sourceCommit&&m.sha256===policy.artifactSha256&&m.contractVersion===policy.contractVersion,"expected-pin-mismatch");
  requireCheck(m.platform==="win32"&&m.arch==="x64"&&m.minimumNapi===8&&m.filename==="mdse_directory_provider.node"&&Number.isSafeInteger(m.size)&&m.size>0&&m.size<=16*1024*1024,"artifact-metadata-invalid");
  result.checks.push("signed-candidate-manifest-and-external-pins");
  const beforeRoot=directoryWitness(installationRoot);
  const entries=fs.readdirSync(installationRoot);
  requireCheck(entries.length===1&&entries[0]===m.filename,"unexpected-installation-contents");
  const file=path.join(installationRoot,m.filename);
  const first=fs.lstatSync(file,{bigint:true});
  requireCheck(first.isFile()&&!first.isSymbolicLink()&&first.ino!==0n&&first.nlink===1n&&first.size===BigInt(m.size),"unsafe-binary-identity-or-size");
  requireCheck(fs.realpathSync.native(file)===file,"binary-path-alias");
  const fd=fs.openSync(file,"r");
  try{
   requireCheck(stamp(fs.fstatSync(fd,{bigint:true}))===stamp(first),"binary-changed-on-open");
   requireCheck(digest(fs.readFileSync(fd))===m.sha256,"binary-digest-mismatch");
   requireCheck(stamp(fs.fstatSync(fd,{bigint:true}))===stamp(first)&&stamp(fs.lstatSync(file,{bigint:true}))===stamp(first)&&directoryWitness(installationRoot)===beforeRoot,"artifact-changed-during-inspection");
   requireCheck(JSON.stringify(fs.readdirSync(installationRoot))===JSON.stringify([m.filename]),"installation-contents-changed");
  }finally{fs.closeSync(fd);}
  result.checks.push("exact-artifact-size-digest-and-observed-identity");
  result.integrityVerified=true;
  result.artifact={release:m.release,sourceCommit:m.sourceCommit,sha256:m.sha256,contractVersion:m.contractVersion,size:m.size};
  result.hostCompatible=result.host.platform===m.platform&&result.host.arch===m.arch&&result.host.napi>=m.minimumNapi;
  if(!result.hostCompatible)result.holds.push("Current host does not match candidate platform/architecture/Node-API");
  result.status="integrity-verified-review-required";
 }catch(e){
  // Never put corporate paths or raw OS errors in a diagnostic record.
  result.holds.unshift(e?.diagnosticCode??"filesystem-or-crypto-inspection-failed");
 }
 return result;
}
