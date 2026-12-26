import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import path from "node:path";
import {createDesktopDirectoryHost,resolveDesktopDirectoryPort} from "../../core/src/workspace_coordination.ts";
import { stripTypeScriptTypes } from "node:module";
import {isDefinitionHistoryPath,definitionHistoryWriteIssue} from "../src/native_lineage.ts";

// Execute the actual plugin shell against a minimal Obsidian API. Unlike a
// source-only regex test, these cases exercise the navigation callbacks.
const pluginSource = stripTypeScriptTypes(fs.readFileSync(new URL("../src/plugin.ts", import.meta.url), "utf8"), { mode: "strip" });
const obsidian = {
  Plugin: class {}, ItemView: class {}, PluginSettingTab: class {},
  FuzzySuggestModal: class {}, Modal: class {},
};
const sandbox = {
  module: { exports: {} }, require: (name: string) => {
    if (name === "obsidian") return obsidian;
    if (name === "fs") return fs;
    if (name === "path") return path;
    if (name === "crypto") return {createHash};
    throw new Error("Unexpected module: " + name);
  },
  WB: {isDefinitionHistoryPath,definitionHistoryWriteIssue}, CLASSES: {}, MDSE: {}, setTimeout, clearTimeout, console,
};
vm.runInNewContext(pluginSource + "\nmodule.exports.__navTest = { openArtifact, hostFor };", sandbox, { filename: "plugin.ts" });
const Plugin = (sandbox.module as any).exports;
const { openArtifact, hostFor } = Plugin.__navTest;

test("table navigation uses existing Workbench without opening editor tabs", async () => {
  const calls: string[] = [];
  const panel = { view: { app_: { setLens: (lens: string) => calls.push("lens:" + lens) } } };
  const workspace = {
    getLeavesOfType: (type: string) => { assert.equal(type, "mdse-panel"); return [panel]; },
    revealLeaf: async (leaf: unknown) => { assert.equal(leaf, panel); calls.push("reveal"); },
    getLeaf: () => { throw new Error("Workbench navigation created an editor tab"); },
  };
  const plugin = Object.create(Plugin.prototype);
  plugin.app = { workspace };
  plugin.openPanel = async () => { calls.push("panel"); };
  plugin.ensureIndex = async () => { calls.push("index"); };
  plugin.syncSelection = () => { calls.push("selection"); };
  await plugin.openTable("structure");
  assert.deepEqual(calls, ["panel", "index", "lens:structure", "reveal", "selection"]);
});

test("note and canvas artifacts open new editor tabs and reuse existing tabs", async () => {
  const leaves: any[] = [];
  const opened: string[] = [], revealed: string[] = [];
  const workspace = {
    rootSplit: {},
    iterateAllLeaves: (fn: (leaf: any) => void) => leaves.forEach(fn),
    getMostRecentLeaf: () => null,
    getLeaf: (type: string) => {
      assert.equal(type, "tab");
      const leaf = {
        view: { file: null as any },
        openFile: async function (file: any) { this.view.file = file; opened.push(file.path); },
      };
      leaves.push(leaf);
      return leaf;
    },
    revealLeaf: async (leaf: any) => { revealed.push(leaf.view.file?.path); },
  };
  const note = { path: "20_Product Architecture/Controller.md" };
  const canvas = { path: "99_System/22_Views/Workbench Preview 1.canvas" };
  await openArtifact({ workspace }, note);
  await openArtifact({ workspace }, canvas);
  await openArtifact({ workspace }, note);
  assert.deepEqual(opened, [note.path, canvas.path]);
  assert.deepEqual(revealed, [note.path, canvas.path, note.path]);
  assert.equal(leaves.length, 2);
});

test("host note navigation follows editor-tab policy", async () => {
  let openedType: string | null = null;
  const file = { path: "example.md" };
  const workspace = {
    rootSplit: {}, iterateAllLeaves: (_fn: unknown) => {},
    getMostRecentLeaf: () => null,
    getLeaf: (type: string) => {
      openedType = type;
      return { openFile: async (_file: unknown) => {}, view: { file } };
    },
    revealLeaf: async (_leaf: unknown) => {},
  };
  const plugin = {
    app: {
      workspace, vault: { getAbstractFileByPath: (p: string) => p === file.path ? file : null },
      metadataCache: { getFirstLinkpathDest: () => null },
    },
  };
  hostFor(plugin).openNote(file.path);
  await new Promise((r) => setImmediate(r));
  assert.equal(openedType, "tab");
});

test("panel no longer offers a main-window table launcher", () => {
  const panel = fs.readFileSync(new URL("../src/panel.ts", import.meta.url), "utf8");
  assert.doesNotMatch(panel, /Table in main window/);
  assert.match(pluginSource, /Show MDSE table in Workbench/);
});


test("search result and Pick notes use the pinned Canvas writer, not a new preview", () => {
  const panel = fs.readFileSync(new URL("../src/panel.ts", import.meta.url), "utf8");
  assert.match(panel, /"Add selected to current Canvas"/);
  assert.match(panel, /busy\(place, "Adding…", \(\) => host\.addToCanvas!\("", \[\.\.\.pickSel\], destination\)\)/);
  assert.match(panel, /busy\(fresh, "Creating…", \(\) => host\.openPickCanvas!\(/);
  assert.match(panel, /busy\(addSelected, "Adding…", reported\(\(\) => host\.addToCanvas!\("", picked\(\), target\)\)\)/);
  assert.match(panel, /busy\(b, "Adding…", reported\(\(\) => host\.addToCanvas!\("", \[hit\.path\], target!\)\)\)/);
  assert.doesNotMatch(panel, /busy\(place, "Placing…", \(\) => host\.openPickCanvas!\(/);
});

test("Canvas search action refuses to target a different Canvas after indexing", async () => {
  const plugin = Object.create(Plugin.prototype);
  const notes = new Map([["20_Model/Note A.md", {}]]);
  plugin.ix = { notes };
  plugin.previews = new Map();
  plugin.app = { workspace: { revealLeaf: async () => {} } };
  let destination = "Saved/Original.canvas";
  plugin.canvasTarget = () => ({ path: destination, leaf: {} });
  plugin.ensureIndex = async () => { destination = "Saved/Other.canvas"; };
  let wasWritten = false;
  plugin.editTarget = async () => { wasWritten = true; };
  await assert.rejects(hostFor(plugin).addToCanvas("", ["20_Model/Note A.md"], "Saved/Original.canvas"),
    /Canvas target changed or closed/);
  assert.equal(wasWritten, false);
});

test("Canvas search action adds multiple notes to the named Canvas without replacing it", async () => {
  const plugin = Object.create(Plugin.prototype);
  const canvasPath = "Saved/Investigation.canvas";
  const notes = new Map([["20_Model/Note A.md", {}], ["20_Model/Note B.md", {}]]);
  const existing = { nodes: [{ id: "existing", type: "file", file: "20_Model/Existing.md", x: 17, y: 28, width: 220, height: 100 }], edges: [] };
  let stored = JSON.stringify(existing);
  const calls: string[] = [];
  plugin.ix = { notes };
  plugin.previews = new Map();
  plugin.canvasTarget = () => ({ path: canvasPath, leaf: { id: "saved-leaf" } });
  plugin.ensureIndex = async () => {};
  plugin.app = { workspace: { revealLeaf: async () => { calls.push("reveal"); } } };
  plugin.editTarget = async (target: any, change: (text: string) => string | null) => {
    assert.equal(target.path, canvasPath);
    const updated = change(stored);
    if (updated !== null) stored = updated;
    calls.push("write");
  };
  sandbox.WB.addToCanvas = (doc: any, _index: any, _anchor: any, paths: string[]) => ({
    doc: { nodes: [...doc.nodes, ...paths.map((p) => ({ id: p, type: "file", file: p, x: 500, y: 600, width: 220, height: 100 }))], edges: doc.edges },
    added: paths.length, present: 0, lineIds: [],
  });
  sandbox.WB.refreshCanvas = (doc: any) => ({ doc, linesAdded: 0, linesRemoved: 0 });
  const result = await hostFor(plugin).addToCanvas("", ["20_Model/Note A.md", "20_Model/Note B.md"], canvasPath);
  assert.match(result, /Added 2 notes to Saved\/Investigation\.canvas/);
  assert.deepEqual(calls, ["write", "reveal"]);
  const output = JSON.parse(stored);
  assert.equal(output.nodes.length, 3);
  assert.deepEqual(output.nodes[0], existing.nodes[0]);
});


test("Canvas tab changes refresh search destination without resetting an active edit form", () => {
  assert.match(pluginSource, /workspace\.on\("active-leaf-change"/);
  assert.match(pluginSource, /if\(!\["edit","flow"\]\.includes\(panel\.lens\?\.\(\)\)\)panel\.refresh\?\.\(\)/);
  assert.match(pluginSource, /panel\.refresh\?\.\(\)/);
});


test("all workflow lenses are context-scoped; unlinked elements use Search", () => {
  const panel = fs.readFileSync(new URL("../src/panel.ts", import.meta.url), "utf8");
  assert.doesNotMatch(panel, /everything in the vault/);
  assert.doesNotMatch(panel, /\["notes", "All notes"\]/);
  assert.doesNotMatch(panel, /scope = "all"/);
  assert.match(panel, /Search to add unrelated notes to a Canvas/);
  assert.match(panel, /"Add selected to current Canvas"/);
  assert.match(panel, /"Select shown"/);
  assert.match(panel, /selected to Canvas/);
  const views = fs.readFileSync(new URL("../src/views.ts", import.meta.url), "utf8");
  assert.doesNotMatch(views, /id: "part-registry"/);
  assert.doesNotMatch(views, /title: "All relationships"/);
});

test("canvas projection uses explicit pinned Workbench context even if global selection changes",async()=>{
 const plugin=Object.create(Plugin.prototype);plugin.selected="other.md";plugin.ix={notes:new Map([["pinned.md",{}],["other.md",{}]])};
 plugin.ensureIndex=async()=>{plugin.selected="other.md";};plugin.limited=async(build:any)=>build();sandbox.WB.internalCanvas=(_ix:any,p:string)=>p;
 assert.equal(await hostFor(plugin).openCanvas("internal",{},"pinned.md"),"pinned.md");
 await assert.rejects(hostFor(plugin).openCanvas("internal",{},"missing.md"),/Open a model note/);
});
test("review mutations route through the guarded transaction plan and retain preview baseline",async()=>{
 const plugin=Object.create(Plugin.prototype);plugin.ix={notes:new Map([["issue.md",{type:"Issue",title:"Synthetic issue"}]])};plugin.files=new Map([["issue.md","original"]]);plugin.app={vault:{getAbstractFileByPath:()=>({})}};
 (sandbox.MDSE as any).setFrontmatterField=(before:string)=>({changed:true,text:before+" changed"});
 plugin.applyPlan=async(plan:any)=>{assert.deepEqual(JSON.parse(JSON.stringify(plan.writes)),[{path:"issue.md",before:"original",after:"original changed"}]);return {message:"applied",undo:async()=>"undone"};};
 assert.equal((await plugin.updateNote("issue.md",{kind:"status",value:"Active"})).message,"applied");
});

test("redline copy, export and completed-flow reconciliation use exactly the outer engineering mutation lease",async()=>{
 const plugin=Object.create(Plugin.prototype),calls:string[]=[],wb=sandbox.WB as any;
 const dir=fs.mkdtempSync(tmpdir()+"/mdse-redline-shell-");
 const file={extension:"md",path:"synthetic.md"},bytes=new TextEncoder().encode("synthetic image");
 const rec={flow:"RDL",flowId:"RDL-2612-0001",guid:"20261219000000000aaaaaaaaaaaaa",author:"pilot",created:"2026-12-19T00:00:00Z",pick:"synthetic.md",status:"open",vals:{"rs.stmt":"Reason","d.summary":"Markup"}};
 let held=false;
 plugin.author="pilot";plugin.txQueue=Promise.resolve();plugin.settings={extRoots:[{name:"redlines",path:dir}]};
 plugin.app={vault:{adapter:{getBasePath:()=>dir},getAbstractFileByPath:()=>file,getMarkdownFiles:()=>[file],read:async()=>"note"}};
 plugin.withEngineeringMutation=async(fn:()=>Promise<any>)=>{assert.equal(held,false);held=true;calls.push("lease");try{return await fn();}finally{held=false;calls.push("release");}};
 plugin.managedTransactionEvidence=async()=>{assert.equal(held,true);};
 plugin.redlineFileHost=()=>({read:async()=>bytes,verify:async()=>{},binding:()=>"bound",preflight:()=>{assert.equal(held,true);}});
 plugin.fileCachePut=async()=>{assert.equal(held,true);};
 wb.workspaceCoordination=()=>{throw Error("nested lease must never be constructed");};
 wb.REDLINE_EXPORT_ROOT="redlines";
 let issue="";wb.validateRequestFlowRecord=(_r:any,files:Map<string,string>)=>{assert.equal(held,true);assert.equal(files.get("synthetic.md"),"note");return issue;};
 wb.redlineTargetIssue=()=>"";wb.listFlows=()=>[];
 wb.planRedlineCopy=()=>({copyPath:"synthetic.png"});
 wb.applyRedlineCopy=async()=>{assert.equal(held,true);calls.push("copy");return {path:"synthetic.png",reused:false};};
 wb.redlineWorkingCopies=()=>[{guid:rec.guid,copyPath:"synthetic.png",record:{sourceSha256:"different"}}];
  wb.redlineOpenPath=(_note:any,identity:any,copyPath:string)=>{assert.equal(held,true);assert.equal(identity.guid,rec.guid);assert.equal(copyPath,"synthetic.png");return true;};
 wb.applyRedlineExport=async()=>{assert.equal(held,true);calls.push("export");return {file:"SYN/SYN RL1.png",ref:{sha256:"hash"},removed:false};};
 wb.reconcileRedlineExport=async()=>{assert.equal(held,true);calls.push("reconcile");return {file:"SYN/SYN RL1.png",removed:false};};
 try{
  assert.equal((await plugin.confirmRedlineCopy(rec,{},"note")).path,"synthetic.png");
  assert.equal((await plugin.exportRedline(rec)).file,"SYN/SYN RL1.png");
  assert.equal((await plugin.exportRedline(rec,true)).file,"SYN/SYN RL1.png");
  assert.deepEqual(calls,["lease","copy","release","lease","export","release","lease","reconcile","release"]);
  issue="Original request changed";await assert.rejects(plugin.confirmRedlineCopy(rec,{},"note"),/Original request changed/);await assert.rejects(plugin.exportRedline(rec),/Original request changed/);
  assert.deepEqual(calls.slice(-4),["lease","release","lease","release"]);
 }finally{fs.rmdirSync(dir);delete wb.workspaceCoordination;delete wb.REDLINE_EXPORT_ROOT;delete wb.planRedlineCopy;delete wb.applyRedlineCopy;delete wb.redlineWorkingCopies;delete wb.redlineOpenPath;delete wb.applyRedlineExport;delete wb.reconcileRedlineExport;delete wb.validateRequestFlowRecord;delete wb.redlineTargetIssue;delete wb.listFlows;}
});

test("Workbench desktop shell resolves the same explicit root capability without selecting a module from settings",()=>{
 const plugin=Object.create(Plugin.prototype),root=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"mdse-host-shell-"))),external=root+"-external",wb=sandbox.WB as any;
 fs.mkdirSync(external);
 try{
  wb.resolveDesktopDirectoryPort=resolveDesktopDirectoryPort;
  const port=(canonicalRoot:string)=>({canonicalRoot,flushDirectory(){},registerCreatedDirectory(){}});
  plugin.desktopDirectoryHost=createDesktopDirectoryHost(fs,path,[{scope:"vault",port:port(root)},{scope:"redline-output",port:port(external)}]);
  const a=plugin.directoryWritePort(root),b=plugin.directoryWritePort(external,"redline-output");
  assert.equal(a,plugin.directoryWritePort(root));assert.notEqual(a,b);
  assert.throws(()=>plugin.directoryWritePort(external),/root mismatch/);
 }finally{delete wb.resolveDesktopDirectoryPort;fs.rmdirSync(external);fs.rmdirSync(root);}
});

test("Workbench transaction refuses stale new numbered identity at a different live path before journal preparation",async()=>{
 const MDSE=(await import("../../core/src/mdse_core.js")).default;
 const previous=sandbox.MDSE;sandbox.MDSE=MDSE;
 const p=Object.create(Plugin.prototype);
 const note=(id:string,uid:string)=>"---\ntype: Object\nsubtype: part\nid: "+id+"\nuid: "+uid+"\nstatus: Draft\ntags: []\n---\n";
 const actual=note("OBJ-00005","20261224000000000example------");
 const incoming=note("OBJ-00005","20261224000000001example------");
 p.files=new Map();let readLive=0,rebuild=0;
 p.app={vault:{getMarkdownFiles:()=>[{path:"Other/Already.md"}],getAbstractFileByPath:()=>null,
  read:async()=>{readLive++;return actual;},cachedRead:async()=>{throw Error("Must read live bytes");}}};
 p.laterRebuild=()=>{rebuild++;};
 p.managedTransactionEvidence=async()=>{throw Error("Must not prepare journal");};
 try{
  await assert.rejects(()=>p.runNoteTransaction("New",[{path:"New/OBJ-00005.md",before:null,after:incoming}],undefined,true),/Identity allocation changed/);
  assert.equal(readLive,1);assert.equal(rebuild,1);assert.equal(p.files.get("Other/Already.md"),actual);
 }finally{sandbox.MDSE=previous;}
});

test("Workbench undo of newly created numbered element retires its ID instead of deleting the allocation",async()=>{
 const MDSE=(await import("../../core/src/mdse_core.js")).default,previous=sandbox.MDSE,wb=sandbox.WB as any;
 sandbox.MDSE=MDSE;
 const p=Object.create(Plugin.prototype);p.txQueue=Promise.resolve();p.files=new Map();p.author="example------";
 p.withEngineeringMutation=async(fn:any)=>fn();
 wb.withNumberRegister=(_files:any,writes:any)=>writes;
 wb.newNumberIdentity=()=>null;
 const recorded:any[]=[];
 p.runNoteTransaction=async(summary:string,writes:any)=>recorded.push({summary,writes});
 const text="---\ntype: Object\nsubtype: part\nid: OBJ-00020\nuid: 20261224000000000example------\nstatus: Draft\ntags: []\n---\n";
 try{
  const result=await p.applyPlan({summary:"New model note",writes:[{path:"OBJ-00020.md",before:null,after:text}],problems:[]});
  assert.match(await result.undo(),/retired model identity/);
  const retired=recorded[1].writes[0];assert.equal(retired.before,text);assert.equal(MDSE.parse(retired.after).meta.id,"OBJ-00020");
  assert.equal(MDSE.parse(retired.after).meta.status,"Retired");
 }finally{sandbox.MDSE=previous;delete wb.withNumberRegister;delete wb.newNumberIdentity;}
});

test("registered open and inline reader follow local mapped roots and refuse stale or missing live source",async()=>{
 const wb=sandbox.WB as any,previous={...wb},plugin=Object.create(Plugin.prototype);
 Object.assign(wb,await import("../src/ext_files.ts"),await import("../../core/src/document_identity.ts"),await import("../../core/src/portable_locations.ts"),await import("../../core/src/workspace_coordination.ts"),{REDLINE_COPY_LIMIT:25*1024*1024});
 const base=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"mdse-portable-shell-"))); // the tool opens the resolved path; macOS and Windows temp folders are aliases
 try{
  const a=path.join(base,"user-a"),b=path.join(base,"user-b");fs.mkdirSync(a);fs.mkdirSync(b);
  const name="synthetic.pdf",bytes=Buffer.from("approved");
  for(const root of [a,b])fs.writeFileSync(path.join(root,name),bytes);
  const ref={root:"pdm-drawings",file:name,size:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
  const opened:string[]=[];plugin.openDocumentPath=async(p:string)=>{opened.push(p);};
  plugin.settings={extRoots:[{name:ref.root,path:a}]};
  assert.equal((await plugin.extView(ref)).state,"ok");await plugin.openExternal(ref);
  plugin.settings.extRoots[0].path=b;
  assert.equal((await plugin.extView(ref)).state,"ok");await plugin.openExternal(ref);
  assert.deepEqual(opened,[path.join(a,name),path.join(b,name)]);
  const file=path.join(b,name),st=fs.statSync(file);fs.writeFileSync(file,"obsolete");fs.utimesSync(file,st.atime,st.mtime);
  const changed=await plugin.extView(ref);assert.equal(changed.state,"changed");assert.equal(changed.bytes,null);
  await assert.rejects(()=>plugin.openExternal(ref),/differ/);
  fs.unlinkSync(file);assert.equal((await plugin.extView(ref)).state,"missing");
  await assert.rejects(()=>plugin.openExternal(ref),/unavailable/);
  plugin.settings.extRoots.push({name:ref.root,path:a});
  assert.equal((await plugin.extView(ref)).state,"unmapped");
  assert.equal(opened.length,2);
 }finally{fs.rmSync(base,{recursive:true,force:true});for(const k of Object.keys(wb))delete wb[k];Object.assign(wb,previous);}
});
