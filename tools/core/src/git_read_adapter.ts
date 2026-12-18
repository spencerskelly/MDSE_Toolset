/* Read-only Git host adapter. The desktop supplies bounded, non-shell execution
 * and canonical path comparisons. The configured target is explicit. */
import type { SyncLocal, SyncRemote } from "./sync_controller.ts";
export interface GitResult { code: number; stdout: string }
export interface GitReadHost {
  run(args: readonly string[]): Promise<GitResult>;
  sameRoot(path: string): Promise<boolean>;
  exists(path: string): Promise<boolean>;
}
/** Resolve both spellings through the native filesystem. Never case-fold a
 * path: Windows can contain case-sensitive directories. When the canonical
 * spellings still differ, require a nonzero filesystem object identity. */
export function sameGitDirectory(fs:typeof import("node:fs"),a:string,b:string):boolean {
  const x=fs.realpathSync.native(a),y=fs.realpathSync.native(b);
  const sx=fs.statSync(x,{bigint:true}),sy=fs.statSync(y,{bigint:true});
  if(!sx.isDirectory()||!sy.isDirectory())return false;
  if(x===y)return true;
  return sx.ino!==0n&&sy.ino!==0n&&sx.dev===sy.dev&&sx.ino===sy.ino;
}
export interface GitTarget { remote: string; branch: string }
function gitTargetValid(target: GitTarget): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(target.remote) &&
    /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(target.branch) &&
    !target.branch.includes("..") && !target.branch.includes("//") &&
    !target.branch.endsWith("/") && !target.branch.endsWith(".") &&
    target.branch.split("/").every(p=>!p.startsWith(".")&&!p.endsWith(".lock"));
}
function gitOid(value: string): boolean { return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value); }
export function gitReadAdapter(host: GitReadHost, target: GitTarget) {
  if (!gitTargetValid(target)) throw Error("Configure an explicit valid Git remote and shared branch");
  const expected = {...target}, ref = "refs/heads/"+expected.branch;
  const tracking = "refs/remotes/"+expected.remote+"/"+expected.branch;
  const run = async (...args: string[]): Promise<GitResult> => host.run(["--no-optional-locks", "-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never",...args]);
  const read = async (...args: string[]): Promise<string> => {
    const r=await run(...args);if(r.code!==0)throw Error("Git inspection failed: "+args[0]);return r.stdout.trimEnd();
  };
  const optional = async (...args: string[]): Promise<string|null> => {
    const r=await run(...args);return r.code===0?r.stdout.trimEnd():null;
  };
  async function inspect(): Promise<SyncLocal> {
    if(await read("rev-parse","--is-inside-work-tree")!=="true"||!await host.sameRoot(await read("rev-parse","--show-toplevel")))throw Error("Vault must be the Git working-tree root");
    const branch=await optional("symbolic-ref","--quiet","--short","HEAD");
    const head=await optional("rev-parse","--verify","HEAD");
    const upstream=branch?await optional("rev-parse","--symbolic-full-name","@{upstream}"):null;
    const upstreamHead=upstream?await optional("rev-parse","--verify","@{upstream}"):null;
    const remote=await optional("config","--get","branch."+expected.branch+".remote");
    const merge=await optional("config","--get","branch."+expected.branch+".merge");
    const dirty=(await read("status","--porcelain=v1","-z","--untracked-files=all","--ignore-submodules=none")).length>0;
    const unmerged=(await read("ls-files","--unmerged","-z")).length>0;
    const operations:string[]=[];
    for(const name of ["MERGE_HEAD","CHERRY_PICK_HEAD","REVERT_HEAD","rebase-merge","rebase-apply","sequencer","BISECT_START"]){
      if(await host.exists(await read("rev-parse","--path-format=absolute","--git-path",name)))operations.push(name);
    }
    const counts=head&&upstreamHead?await optional("rev-list","--left-right","--count","HEAD...@{upstream}"):null;
    const match=counts?.match(/^(\d+)\s+(\d+)$/);
    const blockers:string[]=[];
    if(branch!==expected.branch||upstream!==tracking||remote!==expected.remote||merge!==ref)blockers.push("Current branch/upstream does not match configured collaboration target");
    if(!head||!gitOid(head)||!upstreamHead||!gitOid(upstreamHead))blockers.push("Commit identity unavailable");
    return {branch,head,upstream,upstreamHead,ahead:match?Number(match[1]):null,behind:match?Number(match[2]):null,dirty,unmerged,operations,blockers};
  }
  async function observe(local: SyncLocal): Promise<SyncRemote> {
    if(local.branch!==expected.branch||local.upstream!==tracking||local.blockers.length)return {kind:"review",reason:"Configured target mismatch"};
    const r=await run("ls-remote","--exit-code","--refs",expected.remote,ref);
    if(r.code===2)return {kind:"review",reason:"Configured remote branch not found"};
    if(r.code!==0)return {kind:"unreachable",reason:"Remote unavailable; check connectivity, credentials and Git configuration"};
    const rows=r.stdout.trim().split(/\r?\n/);
    const pair=rows[0]?.split("\t");
    if(rows.length!==1||!pair||pair.length!==2||!gitOid(pair[0]??"")||pair[1]!==ref)return {kind:"review",reason:"Unexpected remote branch response"};
    return {kind:"observed",head:pair[0]!};
  }
  return {inspect,observe};
}

/** Mutation preflight, distinct from read-only monitoring. Avoid history
 * substitutions and index flags that can conceal local working-tree changes. */
export async function assertGitMutationRepository(host:GitReadHost):Promise<void>{
 const out=async(...args:string[])=>{const r=await host.run(["--no-optional-locks","--no-replace-objects","-c","core.fsmonitor=false",...args]);if(r.code!==0)throw Error("Cannot establish Git mutation preconditions: "+args[0]);return r.stdout;};
 if((await out("rev-parse","--is-shallow-repository")).trim()!=="false")throw Error("Shallow or unknown repository history; mutation blocked");
 if((await out("for-each-ref","--format=%(refname)","refs/replace")).trim())throw Error("Replacement refs present; mutation blocked");
 for(const name of ["info/grafts","index.lock"]){
  const p=(await out("rev-parse","--path-format=absolute","--git-path",name)).trim();
  if(!p||await host.exists(p))throw Error("Git graft or index lock requires review: "+name);
 }
 const flags=await out("ls-files","-v","-z");
 if(flags&&(flags.includes("\uFFFD")||!flags.endsWith("\0")||flags.slice(0,-1).split("\0").some(row=>!/^H .+$/s.test(row))))throw Error("Nonstandard or hidden index entries require review (assume-unchanged, skip-worktree, conflicts)");
}
