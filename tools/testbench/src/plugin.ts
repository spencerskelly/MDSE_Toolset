/* Testbench Obsidian shell (D-0170). Everything of substance is in tb_view.ts and the shared modules; this file supplies
 * the vault's notes, the model index, this computer's database (.mdse/testbench.db), file writes with compare-before-write
 * and Undo, the capture inbox (a folder in or outside the vault) and the phone capture server. Desktop only. */
declare const require: (id: string) => any;
declare const module: { exports: unknown };
declare const TB: any;
declare const CLASSES: any;
declare const initSqlJs: (o: { wasmBinary: Uint8Array }) => Promise<any>;
declare const SQLJS_WASM_B64: string;
declare const qrcode: any;
const obsidian = require("obsidian");
const VIEW = "mdse-testbench";
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const DEFAULTS = { reportFolder: "Test Reports", inboxFolder: "", keepOriginals: false, port: 0, minutes: 15, testedBy: "" };

async function ensureFolder(app: any, dir: string): Promise<void> {
  if (!dir) return; let cur = "";
  for (const part of dir.split("/")) { cur = cur ? cur + "/" + part : part; if (!app.vault.getAbstractFileByPath(cur)) { try { await app.vault.createFolder(cur); } catch { /* made meanwhile */ } } }
}
const isAbsolute = (p: string): boolean => /^([A-Za-z]:[\\/]|\/|\\\\)/.test(p);

class TestbenchView extends obsidian.ItemView {
  plugin: any; ui: any = null;
  constructor(leaf: any, plugin: any) { super(leaf); this.plugin = plugin; }
  getViewType() { return VIEW; }
  getDisplayText() { return "Testbench"; }
  getIcon() { return "flask-conical"; }
  async onOpen() { this.ui = TB.mountTestbench(this.contentEl, this.plugin.host()); this.plugin.views.add(this); }
  async onClose() { this.plugin.views.delete(this); this.ui?.destroy(); this.ui = null; }
}

class TestbenchSettingTab extends obsidian.PluginSettingTab {
  plugin: any;
  constructor(app: any, plugin: any) { super(app, plugin); this.plugin = plugin; }
  display() {
    const el = this.containerEl, p = this.plugin, save = async () => { await p.writePersonalSettings("testbench-settings.json",p.settings); };
    el.empty(); el.createEl("h2", { text: "MDSE Testbench" });
    new obsidian.Setting(el).setName("Report folder").setDesc("Each run gets its own folder here: the report note and its evidence files.")
      .addText((t: any) => t.setPlaceholder(DEFAULTS.reportFolder).setValue(p.settings.reportFolder).onChange(async (v: string) => { p.settings.reportFolder = v.trim() || DEFAULTS.reportFolder; await save(); }));
    new obsidian.Setting(el).setName("Capture inbox").setDesc("The folder this bench's scope or DAQ saves to: a full path on this computer or a network share, or a folder in the vault. New files are offered for the current step.")
      .addText((t: any) => t.setPlaceholder("for example D:\\ScopeExports").setValue(p.settings.inboxFolder).onChange(async (v: string) => { p.settings.inboxFolder = v.trim(); await save(); }));
    const mapInput=el.createEl("input",{attr:{type:"file",accept:".json"}});
    new obsidian.Setting(el).setName("Load workspace location map").setDesc("Use the dedicated capture-inbox root from the same private map as Importer and Workbench. Reports remain vault-relative.").addButton((b:any)=>b.setButtonText("Review capture inbox").onClick(async()=>{
      try{
        const f=mapInput.files?.[0],a=p.app.vault.adapter;
        if(!f||f.size>1024*1024||typeof a.getBasePath!=="function")throw Error("Select the location map (up to 1 MiB) in a desktop vault.");
        const uid=TB.workspaceVaultUid(await a.read(".vault.yaml")),map=TB.desktopMappedLocations(JSON.parse(await f.text()),uid,a.getBasePath(),["capture-inbox"]),folder=map.get("capture-inbox");
        if(!window.confirm("Use this capture inbox?\n"+folder+"\nNo files will be moved."))return;
        if(TB.workspaceVaultUid(await a.read(".vault.yaml"))!==uid)throw Error("Vault changed; review again.");
        const old=p.settings.inboxFolder;p.settings.inboxFolder=folder;
        try{await save();}catch(e){p.settings.inboxFolder=old;throw e;}
        this.display();new obsidian.Notice("MDSE: capture inbox mapped.");
      }catch(e:any){new obsidian.Notice("MDSE: location map held: "+String(e?.message??e),10000);}
    }));
    new obsidian.Setting(el).setName("Tested by").setDesc("Filled in on new runs.")
      .addText((t: any) => t.setValue(p.settings.testedBy).onChange(async (v: string) => { p.settings.testedBy = v.trim(); await save(); }));
    new obsidian.Setting(el).setName("Keep original photos").setDesc("Off: photos are shrunk to 2000 px (JPEG) before they are stored, which keeps the vault small.")
      .addToggle((t: any) => t.setValue(p.settings.keepOriginals).onChange(async (v: boolean) => { p.settings.keepOriginals = v; await save(); }));
    new obsidian.Setting(el).setName("Phone capture port").setDesc("0 picks a free port each time. Set a fixed port if IT opens one in the firewall for this computer.")
      .addText((t: any) => t.setValue(String(p.settings.port)).onChange(async (v: string) => { const n = Number(v); p.settings.port = Number.isInteger(n) && n >= 0 && n < 65536 ? n : 0; await save(); }));
    new obsidian.Setting(el).setName("Phone capture time limit (minutes)")
      .addText((t: any) => t.setValue(String(p.settings.minutes)).onChange(async (v: string) => { const n = Number(v); p.settings.minutes = n > 0 && n <= 240 ? n : 15; await save(); }));
  }
}

class TestbenchLocalRecoveryModal extends obsidian.Modal {
  plugin:any;closed=false;
  constructor(app:any,plugin:any){super(app);this.plugin=plugin;}
  async onOpen(){
    this.closed=false;const el=this.contentEl;el.empty();el.createEl("h3",{text:"Recover individual test runs"});el.createEl("p",{text:"Verified checkpoints can restore missing compatible local runs. Submitted reports and existing drafts are never overwritten."});
    try{
      const a=this.plugin.personalAdapter(),SQL=await initSqlJs({wasmBinary:TB.base64Bytes(SQLJS_WASM_B64)});
      const host={list:async(root:string)=>(await a.exists(root))?a.list(root):{files:[],folders:[]},read:async(p:string)=>(await a.exists(p))?new Uint8Array(await a.readBinary(p)):null};
      const inventory=await TB.listLocalDbCheckpoints(host,TB.TB_DB_PATH);if(this.closed)return;
      el.createEl("p",{text:inventory.candidates.length+" checkpoints · "+inventory.held.length+" held entries. Names identify content, not time."});
      if(inventory.held.length)el.createEl("p",{text:inventory.held.slice(0,50).join("; ")});if(!inventory.candidates.length)return;
      const select=el.createEl("select");for(const rel of inventory.candidates)select.createEl("option",{text:rel.split("/").at(-1),value:rel});
      const inspect=el.createEl("button",{text:"Inspect checkpoint"}),body=el.createDiv();let serial=0,busy=false;
      const read=(rel:string)=>TB.inspectLocalDbCheckpoint(host,TB.TB_DB_PATH,rel,(bytes:Uint8Array)=>TB.openTestbenchDb(SQL,bytes));
      select.onchange=()=>{++serial;body.empty();};
      inspect.onclick=async()=>{if(busy||this.closed)return;const request=++serial,rel=select.value;busy=true;inspect.disabled=true;body.empty();
        try{const report=await read(rel);if(this.closed||request!==serial)return;const rows=report.result.tables.find((t:any)=>t.name==="drafts")?.rows??[];
          for(const row of rows){
            const r=TB.inspectRunDraft(row,this.plugin.files,this.plugin.author),box=body.createEl("details");box.createEl("summary",{text:r.state+" · "+r.runId+" · "+r.title});box.createEl("p",{text:r.progress+" · "+r.detail});
            const raw=box.createEl("textarea");raw.readOnly=true;raw.rows=8;raw.style.width="100%";raw.value=r.raw;
            const db=this.plugin.db,exists=db?.one("SELECT guid FROM drafts WHERE guid = ?",[r.guid]);
            if(exists)box.createEl("p",{text:"Existing local draft preserved; compare manually."});
            if(!exists&&db&&this.plugin.localDbCheckpoint&&r.state!=="review"&&r.run){
              const restore=box.createEl("button",{text:"Restore this missing run"});
              restore.onclick=async()=>{if(busy||this.closed||request!==serial)return;busy=true;restore.disabled=true;
                try{const next=await read(rel);if(this.closed||request!==serial)return;const found=next.result.tables.find((t:any)=>t.name==="drafts")?.rows.filter((x:any)=>x.guid===row.guid)??[];
                  if(found.length!==1||JSON.stringify(found[0])!==JSON.stringify(row))throw Error("Checkpoint row changed");
                  if([...this.plugin.views].some((v:any)=>v.ui?.activeRunGuid()===r.guid))throw Error("Close the active run before restoring");
                  if(!this.plugin.db||!this.plugin.localDbCheckpoint)throw Error("Local database unavailable");
                  await this.plugin.verifyRunEvidence(r.run);if(this.closed||request!==serial)return;
                  TB.restoreRunDraft(this.plugin.db,found[0],this.plugin.files,this.plugin.author);await this.plugin.saveDb();
                  if(!this.closed)box.createEl("p",{text:"Local run restored and save verified."});this.plugin.views.forEach((v:any)=>v.ui?.refresh());
                }catch(e){if(!this.closed)box.createEl("p",{text:"Recovery or save held: "+(e instanceof Error?e.message:String(e))+". Inspect current drafts before retrying."});}finally{busy=false;}};
            }
          }
          const exportBox=body.createEl("details");exportBox.createEl("summary",{text:"Full verified checkpoint JSON"});const out=exportBox.createEl("textarea");out.readOnly=true;out.rows=12;out.value=report.json;out.style.width="100%";
        }catch(e){if(!this.closed&&request===serial)body.createEl("p",{text:e instanceof Error?e.message:String(e)});}finally{busy=false;if(!this.closed)inspect.disabled=false;}};
    }catch(e){if(!this.closed)el.createEl("p",{text:"Recovery inspection held: "+(e instanceof Error?e.message:String(e))});}
  }
  onClose(){this.closed=true;this.contentEl.empty();}
}
module.exports = class MdseTestbench extends obsidian.Plugin {
  // Set only by a future trusted desktop entrypoint, never from vault settings,
  // an environment-selected module, or a native candidate's own observations.
  private desktopDirectoryHost?: {portFor(root:string,scope:"vault"|"redline-output"):any};
  private directoryWritePort(root:string,scope:"vault"|"redline-output"="vault"){
    return TB.resolveDesktopDirectoryPort(require("fs"),require("path"),root,scope,(globalThis as any).process?.platform,this.desktopDirectoryHost);
  }
  settings: any = { ...DEFAULTS }; files: Map<string, string> = new Map(); ix: any = null; db: any = null; author = ""; selected = "";
  views: Set<any> = new Set(); rebuildTimer: any = null; dbTimer: any = null; pairSession: any = null; rebuilding = false;

  personal:any=null;
  async loadPersonalContext(){
    const a=this.app.vault.adapter;
    const marker=await a.exists(".vault.yaml")?await a.read(".vault.yaml"):null;
    const uid=TB.personalProfileUid(marker);
    if(!uid)return {uid:null,author:TB.edAuthor(marker??""),state:null};
    if(typeof a.getBasePath!=="function")throw Error("SharePoint identity requires desktop Obsidian");
    const path=require("path"),os=require("os"),base=(globalThis as any).process.env.LOCALAPPDATA||path.join(os.homedir(),".local","share");
    return TB.readPersonalDesktop(a,require("fs"),path,base);
  }
  async initPersonalContext(){
    try{this.personal=await this.loadPersonalContext();this.author=this.personal.author;
      if(this.personal.uid&&!this.author)new obsidian.Notice("MDSE: select your registered SharePoint author using Bootstrap, then restart Obsidian.",15000);
    }catch(e){this.personal={uid:"held",author:"",state:null};this.author="";new obsidian.Notice("MDSE personal identity held: "+(e instanceof Error?e.message:String(e)),15000);}
  }
  personalAdapter(){
    if(!this.personal)throw Error("Personal context not initialized");
    if(this.personal.uid){if(!this.personal.state)throw Error("Register personal author and restart Obsidian; no shared database fallback");return this.personal.state;}
    return this.app.vault.adapter;
  }
  async verifyPersonalContext(){
    const live=await this.loadPersonalContext();
    if(!this.personal||live.uid!==this.personal.uid||live.uid&&(!live.author||live.author!==this.author))throw Error("SharePoint identity missing or changed; restart Obsidian after review");
  }
  private settingsSession:any=null;
  private settingsFile="";
  async readPersonalSettings(file:string){
    if(this.settingsSession)throw Error("Personal settings already loaded");
    const expectedFile="testbench-settings.json";
    if(file!==expectedFile)throw Error("Unexpected personal settings file");
    const read=async()=>{
      if(!this.personal?.uid)return await this.loadData();
      if(!this.personal.state)return null;
      const a=this.personalAdapter();return await a.exists(file)?JSON.parse(await a.read(file)):null;
    };
    const write=async(value:Record<string,unknown>)=>{
      if(!this.personal?.uid){await this.saveData(value);return;}
      await this.personalAdapter().write(file,JSON.stringify(value,null,2)+"\n");
    };
    this.settingsSession=await TB.personalSettingsSession({read,write,verifyContext:()=>this.verifyPersonalContext()});
    this.settingsFile=file;
    return this.settingsSession.initial;
  }
  async writePersonalSettings(file:string,value:any){
    try{
      if(!this.settingsSession||file!==this.settingsFile)throw Error("Personal settings not initialized");
      await this.settingsSession.save(value);
    }catch(e){new obsidian.Notice("MDSE: personal settings not saved. "+(e instanceof Error?e.message:String(e)),15000);throw e;}
  }
  async onload() {
    await this.initPersonalContext();
    this.settings = { ...DEFAULTS, ...(await this.readPersonalSettings("testbench-settings.json")) };
    this.registerView(VIEW, (leaf: any) => new TestbenchView(leaf, this));
    this.addRibbonIcon("flask-conical", "Open MDSE Testbench", () => this.open());
    this.addCommand({ id: "open", name: "Open Testbench", callback: () => this.open() });
    this.addCommand({id:"local-db-recovery",name:"Inspect local database recovery checkpoints",callback:()=>new TestbenchLocalRecoveryModal(this.app,this).open()});
    this.addCommand({id:"workspace-integrity-holds",name:"Review workspace integrity holds (read-only)",callback:async()=>{try{const r=await this.reviewWorkspaceHolds();new obsidian.Notice(r.holds.length?r.holds.map((h:any)=>h.kind+" "+h.id+": "+h.detail).slice(0,8).join("\n"):"No unresolved journal records observed; "+r.legacyImports.length+" legacy import decisions. Not write authorization.",15000);}catch(e){new obsidian.Notice("Integrity inspection held: "+(e instanceof Error?e.message:String(e)),15000);}}});
    this.addCommand({id:"local-runs",name:"Manage unfinished test runs",callback:()=>void this.open().then((v:any)=>v?.ui?.showDrafts())});
    this.addCommand({ id: "open-report", name: "Open this test report in Testbench", checkCallback: (chk: boolean) => {
      const f = this.app.workspace.getActiveFile?.(); const ok = !!f && /\.md$/.test(f.path) && String(this.files.get(f.path) ?? "").includes("```mdse-run");
      if (ok && !chk) this.open().then((v: any) => { const err = v?.ui?.openRun(f.path); if (err) new obsidian.Notice("MDSE: " + err); });
      return ok; } });
    this.addSettingTab(new TestbenchSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("file-open", (f: any) => { if (f?.extension === "md") this.selected = f.path; }));
    this.app.workspace.onLayoutReady(async () => {
      await this.readVault(); await this.loadDb();
      for (const [ev, fn] of [["modify", (f: any) => this.track(f.path, f)], ["create", (f: any) => this.track(f.path, f)], ["delete", (f: any) => this.track(f.path, null)],
        ["rename", (f: any, old: string) => { this.track(old, null); this.track(f.path, f); }]] as Array<[string, (...a: any[]) => void]>) this.registerEvent(this.app.vault.on(ev, fn));
    });
  }
  onunload() { this.indexRebuilder.close(); clearTimeout(this.rebuildTimer); clearTimeout(this.dbTimer); this.saveDb().catch(() => {}); this.pairSession?.close?.(); }

  async open() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf(true); await leaf.setViewState({ type: VIEW, active: true }); }
    this.app.workspace.revealLeaf(leaf);
    return leaf.view;
  }
  async readVault() {
    const files = new Map<string, string>(); let i = 0;
    for (const f of this.app.vault.getMarkdownFiles()) { files.set(f.path, await this.app.vault.cachedRead(f)); if (++i % 300 === 0) await tick(); }
    this.files = files;
    if(!this.personal?.uid){try { this.author = TB.edAuthor(await this.app.vault.adapter.read(".vault.yaml")); } catch { this.author = ""; }}
    await this.rebuild();
  }
  indexMetrics:any=null;
  indexRebuilder:any=TB.createIndexRebuilder(()=>this.files,()=>({classes:CLASSES,yieldEvery:300,yieldFn:tick}),(ix:any,metrics:any)=>{
    this.ix=ix;this.indexMetrics=metrics;
    this.reindexRuns();this.views.forEach(v=>v.ui?.refresh());
  });
  async rebuild(){
    this.rebuilding=true;
    try{await this.indexRebuilder.rebuild();}
    finally{this.rebuilding=this.indexRebuilder.busy();}
  }
  /** Rebuild the run index (a no-op when no report changed) and save the file only if it changed. */
  reindexRuns() { if (!this.db) return; try { TB.indexRuns(this.db, this.files); if (this.db.dirty) this.saveDbLater(); } catch (e) { console.error(e); } }
  trackTickets=new Map<string,object>();
  async track(path: string, file: any) {
    if (!/\.md$/i.test(path)) return;
    const ticket={},source=this.files;this.trackTickets.set(path,ticket);
    let text:string|undefined;
    try{if(file)text=await this.app.vault.cachedRead(file);}
    catch(e){if(this.trackTickets.get(path)===ticket){this.trackTickets.delete(path);console.error("MDSE note read failed",path,e);}return;}
    if(this.trackTickets.get(path)!==ticket)return;
    this.trackTickets.delete(path);
    if(this.files!==source){this.track(path,this.app.vault.getAbstractFileByPath(path));return;}
    if(file&&file.path!==path)return;
    const before=this.files.get(path);
    if(text===undefined)this.files.delete(path);else this.files.set(path,text);
    const after=this.files.get(path);
    if(before===after)return;
    // Reports and other plain notes cannot change the model: re-read the runs, keep the index. Model notes rebuild.
    if (this.ix && TB.isIndexedPath(path) && !TB.isGovernedText(before) && !TB.isGovernedText(after) && !this.rebuildTimer && !this.rebuilding) {
      this.ix.skipped += (after !== undefined ? 1 : 0) - (before !== undefined ? 1 : 0);
      this.reindexRuns(); this.views.forEach((v) => v.ui?.refresh());
      return;
    }
    clearTimeout(this.rebuildTimer); this.rebuildTimer = setTimeout(() => { this.rebuildTimer = null; this.rebuild(); }, 1200);
  }

  /* ---- this computer's database ---- */
  localDbCheckpoint:any=null;
  localDbSaveError="";
  async loadDb() {
    try {
      const SQL=await initSqlJs({wasmBinary:TB.base64Bytes(SQLJS_WASM_B64)}),a=this.personalAdapter(),p=TB.TB_DB_PATH,recovery=TB.localDbRecoveryRoot(p);
      const disk=!this.personal?.uid&&typeof a.getBasePath==="function"?TB.localDbDesktopHost(require("fs"),require("path"),a.getBasePath(),p):null;
      const read=async(rel:string):Promise<Uint8Array|null>=>disk?disk.read(rel):(await a.exists(rel))?new Uint8Array(await a.readBinary(rel)):null;
      const bytes=await read(p);
      if(bytes===null&&await a.exists(recovery))throw Error("Primary database missing with retained checkpoints; explicit recovery required");
      this.db=TB.openTestbenchDb(SQL,bytes);
      const write=async(rel:string,b:Uint8Array)=>{const dir=rel.slice(0,rel.lastIndexOf("/"));let current="";for(const part of dir.split("/")){current=current?current+"/"+part:part;if(!await a.exists(current))await a.mkdir(current);}await a.writeBinary(rel,new Uint8Array(b).buffer);};
      this.localDbCheckpoint= TB.localDbSnapshots(disk??{read,write,retain:async(rel:string,b:Uint8Array)=>{if(await a.exists(rel))throw Error("Local checkpoint appeared; review");await write(rel,b);}},p,bytes,this.db.keptState());
      this.reindexRuns();
      this.views.forEach((v) => v.ui?.refresh());
    } catch(e) {
      this.db=null;this.localDbCheckpoint=null;
      const detail=e instanceof Error?e.message:String(e);
      new obsidian.Notice("MDSE Testbench: local database unavailable. Original files retained; unsaved draft persistence is unavailable. "+detail,15000);
      console.error("MDSE Testbench local database held",e);
    }
  }
  saveDbLater(ms = 1200) { clearTimeout(this.dbTimer); this.dbTimer = setTimeout(() => { this.saveDb().catch((e: unknown) => console.error(e)); }, ms); }
  async coordinateWorkspace<T>(operation:string,fn:()=>Promise<T>):Promise<T>{
    await this.verifyPersonalContext();
    if(this.personal?.uid&&operation==="test-db-save")return fn();
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function"){if(await a.exists(".mdse-workspace.json")||await a.exists(".git")||await a.exists(".mdse/workspace-coordination.json")||await a.exists(".mdse/workspace-lease.json"))throw Error("Managed workspace requires desktop coordination");return fn();}
    const fs=require("fs"),root=a.getBasePath(),port=this.directoryWritePort(root),coord=TB.workspaceCoordination(fs,require("path"),root,port);
    if(operation==="test-db-save"){if(coord.requiresCoordination())TB.assertDirectoryDurability(fs,root,port);return coord.runLocalDraft("testbench-local",operation,fn);}
    if(coord.managed())TB.assertDirectoryDurability(fs,root,port);
    return coord.run("testbench-local",operation,async()=>{
      if(["test-report-transaction","test-report-undo","test-evidence-write","test-guide-write"].includes(operation)){
        const local=coord.managed()?null:this.localLogRoot();
        await TB.assertWorkspaceJournalReady(fs,require("path"),root,()=>require("child_process"),local);
        TB.assertApplicationWriteReady(fs,require("path"),root,coord.managed(),port);if(local)TB.assertApplicationWriteReady(fs,require("path"),local,false);
      }
      return fn();
    });
  }
  async reviewWorkspaceHolds(){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Desktop workspace required for journal review");
    return TB.inspectWorkspaceJournalHolds(require("fs"),require("path"),a.getBasePath(),()=>require("child_process"),this.localLogRoot());
  }
  async saveDb() {
    const db = this.db; if (!db || !db.dirty) return;
    // ADP-004: the database counts as saved only after the write succeeds; saves run one at a time
    if(!this.localDbCheckpoint)throw Error("Local database checkpoint unavailable");
    try{
      await TB.saveDbFile(db,async(b:Uint8Array)=>{
        const kept=db.keptState();
        return this.coordinateWorkspace("test-db-save",()=>this.localDbCheckpoint.save(b,kept));
      });
      this.localDbSaveError="";
    }catch(e){
      const detail=e instanceof Error?e.message:String(e);
      if(this.localDbSaveError!==detail){this.localDbSaveError=detail;new obsidian.Notice("MDSE Testbench: unsaved local database changes; original/checkpoint files preserved. "+detail,15000);}
      throw e;
    }
  }

  /* ---- writes ---- */
  async applyPlan(plan: { summary: string; writes: Array<{ path: string; before: string | null; after: string }>; problems: string[] }) {
    return this.coordinateWorkspace("test-report-transaction",()=>this.applyPlanUnlocked(plan));
  }
  async applyPlanUnlocked(plan: { summary: string; writes: Array<{ path: string; before: string | null; after: string; remove?: boolean }>; problems: string[] }) {
    if(plan.writes.some(w=>w.path.startsWith("_ops/Flows/"))){
      const w=plan.writes[0],rec=w?TB.parseFlowNote(w.after):null;
      if(plan.writes.length!==1||!w||!rec||rec.flow!=="TPL"||rec.author!==this.author||w.remove||w.path!==`_ops/Flows/${rec.flowId}.md`)throw Error("Testbench may only save the shared TPL draft by its registered local author.");
      const live=new Map<string,string>();
      for(const file of this.app.vault.getMarkdownFiles())live.set(file.path,await this.app.vault.read(file));
      const issue=TB.validateRequestFlowWrite(w.after,live),d=TB.flowDef("TPL"),fresh=TB.planSaveFlow(d,rec,live);
      if(issue||fresh.problems.length||fresh.writes.length!==1||fresh.writes[0].before!==w.before||fresh.writes[0].after!==w.after)throw Error(issue||fresh.problems[0]||"Exact plan source changed; review again.");
    }
    const writes=TB.tbTransactionWrites(plan) as Array<{path:string;before:string|null;after:string|null}>;
    await this.runReportTransaction(plan.summary,writes);
    const undo=()=>this.coordinateWorkspace("test-report-undo",async()=>{
      await this.runReportTransaction("Undo: "+plan.summary,TB.tbUndoWrites(writes));
      return "Undone.";
    });
    return {message:plan.summary,undo};
  }
  /** Shared text transaction, with hold-on-failure rather than ad hoc rollback.
   * Existing managed evidence restrictions remain; legacy desktop workspaces
   * retain explicitly weaker readback-only evidence and no durability claim. */
  /** GOV-035, D-0201: this PC's log folder for a SharePoint vault; null for a Git or unspecified vault. */
  localLogRoot():string|null{
    const a=this.app.vault.adapter;if(typeof a.getBasePath!=="function")return null;
    const fs=require("fs"),path=require("path"),root=a.getBasePath();
    let marker:string|null=null;try{marker=fs.readFileSync(path.join(root,".vault.yaml"),"utf8");}catch{marker=null;}
    if(TB.localLogsMode(marker)!=="sharepoint")return null;
    return TB.localTransactionRoot(fs,path,require("os").homedir(),(globalThis as any).process.env,(globalThis as any).process.platform,marker);
  }
  async reportEvidenceContext(){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Desktop filesystem workspace required for report transactions");
    const fs=require("fs"),path=require("path"),root=fs.realpathSync(a.getBasePath()),coord=TB.workspaceCoordination(fs,path,root),managed=coord.managed();
    let evidence=TB.assertApplicationWriteReady(fs,path,root,managed,this.directoryWritePort(root));
    const local=managed?null:this.localLogRoot();
    if(local){TB.assertApplicationWriteReady(fs,path,local,false);evidence={...TB.transactionEvidenceStore(fs,path,local),create:(rel:string,bytes:Uint8Array)=>TB.localLogCreate(fs,path,local,rel,bytes)};}
    if(managed){
      // Private evidence must not enter shared history, matching Workbench.
      const cp=require("child_process"),env={...(globalThis as any).process.env,GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never"};
      for(const key of Object.keys(env))if(/^(GIT_DIR|GIT_WORK_TREE|GIT_COMMON_DIR|GIT_INDEX_FILE|GIT_OBJECT_DIRECTORY|GIT_ALTERNATE_OBJECT_DIRECTORIES|GIT_CONFIG(?:_.*)?)$/.test(key))delete env[key];
      const git=(...args:string[])=>cp.execFileSync("git",["--no-optional-locks","-c","core.fsmonitor=false",...args],{cwd:root,env,encoding:"utf8",timeout:5000,windowsHide:true,maxBuffer:8*1024*1024});
      if(!TB.sameGitDirectory(fs,git("rev-parse","--show-toplevel").trimEnd(),root))throw Error("Vault must be the Git working-tree root");
      git("check-ignore","--no-index","--","_ops/Transactions/probe/prepared.json");
      if(git("ls-files","--","_ops/Transactions").length)throw Error("Transaction evidence must be ignored and untracked");
    }
    const actor=this.author;
    if(!actor)throw Error("Register an author code before writing reports");
    const id="TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join(""),journal="_ops/Transactions/"+id;
    return {managed,local,evidence,actor,id,journal};
  }
  async runReportTransaction(summary:string,writes:Array<{path:string;before:string|null;after:string|null}>){
    const {managed,local,evidence,actor,id,journal}=await this.reportEvidenceContext(),vault=this.app.vault;
    const target=managed?TB.desktopEvidenceWriter(require("fs"),require("path"),vault.adapter.getBasePath(),this.directoryWritePort(vault.adapter.getBasePath())):null;
    const read=async(p:string):Promise<string|null>=>{const f=vault.getAbstractFileByPath(p);return f?await vault.read(f):null;};
    const create=async(p:string,value:unknown)=>{
      const text=JSON.stringify(value,null,2);
      if(managed||local){evidence.create(p,new TextEncoder().encode(text));return;}
      if(await read(p)!==null)throw Error("Transaction evidence exists: "+p);
      await ensureFolder(this.app,p.slice(0,p.lastIndexOf("/")));
      await vault.create(p,text);
      if(await read(p)!==text)throw Error("Transaction evidence readback failed");
    };
    const adapter={read,equal:(x:string,y:string)=>x===y,
      compareWrite:async(p:string,expected:string|null,next:string|null)=>{
        if(await read(p)!==expected)throw Error("Target changed: "+p);
        target?.verifyTarget(p,expected);
        const f=vault.getAbstractFileByPath(p);
        if(expected===null){if(next===null)return;await ensureFolder(this.app,p.slice(0,p.lastIndexOf("/")));if(vault.getAbstractFileByPath(p))throw Error("Target appeared: "+p);await vault.create(p,next);}
        else if(next===null){if(!f||await vault.read(f)!==expected)throw Error("Delete baseline changed: "+p);await vault.delete(f);}
        else{if(!f)throw Error("Target missing: "+p);await vault.process(f,(cur:string)=>{if(cur!==expected)throw Error(p+" changed since it was read. Try again.");return next;});}
        target?.verifyTarget(p,next);
      },
      prepare:(meta:unknown,operations:unknown)=>create(journal+"/prepared.json",{meta,operations}),
      finish:async(receipt:{state:string})=>{if(target&&receipt.state==="completed")for(const write of writes)if(write.before!==write.after)target.verifyTarget(write.path,write.after);await create(journal+"/receipt.json",receipt);}
    };
    try{await TB.tbExecuteTextTransaction(adapter,{id,actor,context:summary,capability:managed?"Managed evidence; guarded Obsidian edits and independent target byte/file/directory flush checks; no cross-host CAS":"Legacy readback evidence only; no durability guarantee",at:new Date().toISOString()},writes);}
    finally{
      for(const w of writes){try{const text=await read(w.path);if(text===null)this.files.delete(w.path);else this.files.set(w.path,text);}catch{/* subsequent rebuild reads disk */}}
      this.rebuild();
    }
  }
  async writeEvidence(path: string, bytes: Uint8Array): Promise<string> {
    return this.coordinateWorkspace("test-evidence-write",()=>this.writeEvidenceUnlocked(path,bytes));
  }
  async writeEvidenceUnlocked(path: string, bytes: Uint8Array): Promise<string> {
    if(!TB.documentSafeRelative(path)||!bytes.length)throw Error("Unsafe or empty evidence file");
    const {managed,local,evidence,actor,id}=await this.reportEvidenceContext(),a=this.app.vault.adapter,vault=this.app.vault;
    const fs=require("fs"),nodePath=require("path"),target=managed?TB.desktopEvidenceWriter(fs,nodePath,a.getBasePath(),this.directoryWritePort(a.getBasePath())):null;
    const dot=path.lastIndexOf("."),stem=dot>path.lastIndexOf("/")?path.slice(0,dot):path,ext=dot>path.lastIndexOf("/")?path.slice(dot):"";
    let p=path,i=2;while(await a.exists(p)){if(i>10000)throw Error("Evidence name limit exceeded");p=stem+"-"+(i++)+ext;}
    const read=async(rel:string):Promise<Uint8Array|null>=>TB.readWithLocalLogs(require("fs"),require("path"),local,rel,async(r:string)=>(await a.exists(r))?new Uint8Array(await a.readBinary(r)):null,(b:Uint8Array)=>b);
    const create=async(rel:string,b:Uint8Array)=>{
      if(target){
        if(!TB.documentSafeRelative(rel))throw Error("Unsafe evidence destination");
        target.verifyTarget(rel,null);
        const parts=rel.split("/"),name=parts.pop()!;let parent=target.root;
        for(const part of parts)parent=target.ensureChild(parent,part);
        await target.createExclusive(nodePath.join(parent,name),b);
        return;
      }
      await ensureFolder(this.app,rel.slice(0,rel.lastIndexOf("/")));
      if(await a.exists(rel))throw Error("Evidence destination appeared; preserve existing file");
      await vault.createBinary(rel,new Uint8Array(b).buffer);
    };
    const retain=async(rel:string,b:Uint8Array)=>{if(managed||local)evidence.create(rel,b);else await create(rel,b);};
    const record=async(rel:string,value:unknown)=>{
      const text=JSON.stringify(value,null,2);
      if(managed||local){evidence.create(rel,new TextEncoder().encode(text));return;}
      await ensureFolder(this.app,rel.slice(0,rel.lastIndexOf("/")));if(await a.exists(rel))throw Error("Evidence record exists");
      const file=await vault.create(rel,text);if(await vault.read(file)!==text)throw Error("Evidence record readback failed");
    };
    await TB.retainedBinaryCreate({read,create,retain,record,verifyTarget:target?(rel:string,expected:Uint8Array|null)=>target.verifyTarget(rel,expected):undefined},{id,actor,context:"Capture test evidence",capability:managed?"Managed evidence; exclusive binary create and independent file/directory flush checks; no cross-host CAS":"Legacy readback evidence only; no durability guarantee",at:new Date().toISOString()},p,bytes);
    return p;
  }

  /* ---- capture inbox ---- */
  async inbox(since: number) {
    const dir = String(this.settings.inboxFolder || "").trim(); if (!dir) return null;
    const out: Array<{ name: string; path: string; size: number; mtime: number }> = [];
    if (isAbsolute(dir)) {
      // asynchronous, so a slow network share or USB stick never freezes Obsidian; a file that vanishes meanwhile is skipped
      const fsp = require("fs").promises, path = require("path");
      const names: string[] = (await fsp.readdir(dir)).filter((n: string) => !n.startsWith("."));
      const stats = await Promise.all(names.map((name) => fsp.stat(path.join(dir, name)).then((st: any) => ({ name, st }), () => null)));
      for (const x of stats) if (x && x.st.isFile() && x.st.mtimeMs >= since) out.push({ name: x.name, path: path.join(dir, x.name), size: x.st.size, mtime: x.st.mtimeMs });
    } else {
      const a = this.app.vault.adapter, list = await a.list(dir);
      for (const full of list.files) { const st = await a.stat(full); const name = full.slice(full.lastIndexOf("/") + 1); if (st && !name.startsWith(".") && st.mtime >= since) out.push({ name, path: full, size: st.size, mtime: st.mtime }); }
    }
    return out.sort((x, y) => y.mtime - x.mtime).slice(0, 50);
  }
  async inboxRead(f: { path: string }): Promise<Uint8Array> {
    if (isAbsolute(f.path)) return new Uint8Array(await require("fs").promises.readFile(f.path));
    return new Uint8Array(await this.app.vault.adapter.readBinary(f.path));
  }

  /* ---- phone capture ---- */
  async pair(label: string, onFile: (u: any) => Promise<string>) {
    if (this.pairSession) { await this.pairSession.close().catch(() => {}); this.pairSession = null; }
    const crypto = require("crypto");
    this.pairSession = await TB.openPairSession({ http: require("http"), os: require("os"), randomHex: (n: number) => crypto.randomBytes(n).toString("hex") },
      { label, port: this.settings.port || 0, minutes: this.settings.minutes, onFile, onClose: () => { this.pairSession = null; } });
    return this.pairSession;
  }
  qr(text: string): string { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createDataURL(6, 2); }

  async verifyRunEvidence(run:any){
    const a=this.app.vault.adapter;
    for(const entry of run.attachments){
      if(!TB.documentSafeRelative(entry.file)||!entry.file.startsWith(run.folder+"/"+run.runId+"/")||!Number.isSafeInteger(entry.bytes)||entry.bytes<=0||entry.bytes>64*1024*1024||!/^[a-f0-9]{64}$/.test(entry.sha256))throw Error("Unsafe or oversized evidence reference: "+entry.file);
      const st=await a.stat(entry.file);if(!st||st.type!=="file"||st.size!==entry.bytes)throw Error("Evidence missing or size changed: "+entry.file);
      const bytes=new Uint8Array(await a.readBinary(entry.file));if(bytes.length!==entry.bytes||await TB.documentContentHash(bytes)!==entry.sha256)throw Error("Evidence content differs: "+entry.file);
    }
  }
  host() {
    const p = this;
    return {
      ix: () => p.ix, files: () => p.files, author: () => p.author, settings: () => p.settings, db: () => p.db,
      open: (path: string) => p.app.workspace.openLinkText(path, "", true),
      applyPlan: (plan: any) => p.applyPlan(plan),
      writeEvidence: (path: string, bytes: Uint8Array) => p.writeEvidence(path, bytes),
      sha256: async (bytes: Uint8Array) => TB.documentContentHash(bytes),
      saveDbLater: () => p.saveDbLater(),
      saveDbNow:()=>p.saveDb(),draftSaveStatus:()=>!p.db?"Local database unavailable":p.localDbSaveError?"Save held: "+p.localDbSaveError:p.db.dirty?"Unsaved database changes":"No pending database save",
      recoverDrafts:()=>new TestbenchLocalRecoveryModal(p.app,p).open(),verifyRunEvidence:(run:any)=>p.verifyRunEvidence(run),
      inbox: (since: number) => p.inbox(since), inboxRead: (f: any) => p.inboxRead(f),
      pair: (label: string, onFile: any) => p.pair(label, onFile), qr: (t: string) => p.qr(t),
      resourceUrl: (path: string) => p.app.vault.adapter.getResourcePath?.(path) ?? "",
      selected: () => p.selected,
      openGuide: async (def: any, heading?: string) => {
        const path = TB.guidePath(def), wanted = TB.renderGuide(def), f = p.app.vault.getAbstractFileByPath(path), cur = f ? await p.app.vault.read(f) : undefined;
        if (TB.guideNeedsWrite(cur, wanted)) await p.coordinateWorkspace("test-guide-write",async()=>{const latest=p.app.vault.getAbstractFileByPath(path),now=latest?await p.app.vault.read(latest):undefined;if(!TB.guideNeedsWrite(now,wanted))return;const a=p.app.vault.adapter;if(typeof a.getBasePath==="function"&&TB.workspaceCoordination(require("fs"),require("path"),a.getBasePath()).managed()){await p.runReportTransaction("Generate flow guide "+def.id,[{path,before:now??null,after:wanted}]);return;}if(latest)await p.app.vault.process(latest,(text:string)=>{if(text!==now)throw Error("Guide changed during review");return wanted;});else {await ensureFolder(p.app,path.slice(0,path.lastIndexOf("/")));await p.app.vault.create(path,wanted);} });
        await p.app.workspace.openLinkText(path + (heading ? "#" + heading : ""), "", "tab");
      },
    };
  }
};
