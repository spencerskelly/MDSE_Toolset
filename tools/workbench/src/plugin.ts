/* Obsidian shell. Everything of substance is in panel.ts / views.ts / index.ts / canvas.ts; this file supplies the vault's
 * files, the one shared index, selection following, the main-window views and the few writes.
 *
 * - The Workbench lives in the RIGHT sidebar and follows the note that is open. Obsidian's own file explorer is the browser.
 * - Tables and canvases open in the MAIN window for the selected note and lens.
 * - A canvas preview is one scratch file in 99_System/22_Views, overwritten by every preview and deleted when the plugin
 *   loads or unloads; a canvas is kept only when the person saves it (D-0022, D-0023).
 * - The only edits to model notes are the two Review actions, each a click by the person, each undoable: set an Issue's
 *   `status`, or resolve (remove) one flag in the user zone (D-0025). */
declare const require: (id: string) => any;
declare const module: { exports: unknown };
declare const CLASSES: any;
declare const initSqlJs: (o: { wasmBinary: Uint8Array }) => Promise<any>;
declare const SQLJS_WASM_B64: string;
declare const MDSE: any;
declare const WB: {
  /** the rest of the generated API (build.mjs `api`), untyped here */
  [name: string]: any;
  mountPanel: (root: HTMLElement, host: unknown, opt: { mode: "panel" | "main"; lens?: string; area?: string; selected?: string; fixedContext?: boolean; savedContext?:unknown }) => any;
  WORKFLOW_ENTRY_LENS: Record<"document" | "define" | "structure" | "verify", string>;
  quickTemplate: (id: string) => { id: string; label: string; area: string; kind: "plain" | "governed"; type?: string; subtype?: string } | undefined;
  planReplacePart: (ix: any, files: Map<string, string>, classes: any, source: string, options: any) => any;
  planPartLifecycle: (ix: any, files: Map<string, string>, source: string, state: "current" | "obsolete", replacement?: string) => any;
  planPlainNote: (template: any, title: string, folder: string, existing: ReadonlySet<string>) => { summary: string; writes: Array<{ path: string; before: null; after: string }>; problems: string[] };
  planAddElement: (ix: any, classes: any, options: { type: string; subtype: string; title: string; folder: string; text: string; author: string }) => { summary: string; writes: Array<{ path: string; before: null; after: string }>; problems: string[] };
  buildIndex: (files: Map<string, string>, options: unknown) => any;
  contextLinkChoices: (ix: any, files: Map<string, string>, origin: string, created: string) => Array<{ rel: string; label: string; from: string; to: string; help: string; inputs: readonly string[]; usageKind: string }>;
  previewContextLinks: (ix: any, files: Map<string, string>, origin: string, plan: any) => { choices: Array<{ rel: string; label: string; from: string; to: string }>; message: string; createdPath: string | null };
  buildIndexAsync: (files: Map<string, string>, o: unknown) => Promise<any>;
  toCanvas: (ix: any, start: string, profile: any, spec?: unknown) => any;
  addToCanvas: (doc: any, ix: any, anchor: string | null, paths: string[], o?: { relations?: boolean }) => { doc: any; added: number; present: number; lineIds: string[] };
  updateIncludedCanvas: (doc: any, ix: any, scope: string[], checked: string[], anchor?: string | null, directChildren?: string[]) => { doc: any; added: number; removed: number; unchanged: number };
  discoveryOverlay: (doc: any, ix: any, sources: string[], limit?: number, mode?: { workflow?: "document" | "define" | "structure" | "verify"; all?: boolean }) => { doc: any; shown: number; available: number };
  discoveryBoundary: (ix: any, sources: string[], mode?: { workflow?: "document" | "define" | "structure" | "verify"; all?: boolean }) => Set<string>;
  clearDiscovery: (doc: any) => any;
  keepDiscoveryCandidates: (doc: any, ix: any, paths: string[]) => { doc: any; kept: number };
  dismissDiscoveryCandidates: (doc: any, paths: string[]) => { doc: any; dismissed: number };
  cardNotePath: (node: any) => string | null;
  structureCanvas: (ix: any, path: string, mode: "direct" | "full") => any;
  addChildren: (doc: any, ix: any, parent: string, paths: string[], o?: { relations?: boolean }) => { doc: any; added: number; present: number; lineIds: string[] };
  refreshCanvas: (doc: any, ix: any, opts?: { completeRelationships?: boolean }) => { doc: any; redrawn: number; missing: number; linesAdded: number; linesRemoved: number };
  autoLayout: (doc: any, ix: any) => { doc: any; moved: number; kept: number };
  cardAction: (doc: any, ix: any, parent: string, kind: string) => { doc: any; action: "collapsed" | "expanded" | "none"; changed: number; capped: boolean };
  pickCanvas: (ix: any, paths: string[], o: { relations: boolean; label: string; group: boolean }) => any;
  buildWithLimit: <R extends { notes: number }>(build: () => R, ask: (count: number) => Promise<number | null>) => Promise<R | null>;
  canvasLimitMessage: (count: number) => string; canvasLimitDefault: (count: number) => number; parseCanvasLimit: (text: string) => number | null; CANVAS_WARN_AT: number; CANVAS_LIMIT_MAX: number;
  PREVIEW_DIR: string; PREVIEW_PATH: string; SAVED_DIR: string;
  edAuthor: (yaml: string) => string; edgeRefOfId: (id: string) => any;
  cdEdgeIds: (doc: any) => Set<string>; cdDrawnLines: (doc: any, known: Set<string>) => Array<{ id: string; from: string | null; to: string | null }>;
  cdChoices: (ix: any, files: Map<string, string>, from: string, to: string) => Array<{ rel: { id: string; label: string; help: string; inputs: string[] }; ok: boolean; usageKind: string }>;
  cdWhyNot: (ix: any, files: Map<string, string>, from: string, to: string) => string; cdOtherWay: (ix: any, files: Map<string, string>, from: string, to: string) => string[]; cdDropLine: (text: string, id: string) => string | null; cdLabelLine: (text: string, id: string, label: string) => string | null;
  planAddRelationship: (ix: any, files: Map<string, string>, o: any) => any; edDiff: (before: string | null, after: string) => { removed: string[]; added: string[] };
  PROFILES: Array<{ name: string; description: string }>; LENSES: Array<[string, string]>; LENS_PROFILE: Record<string, string>; lensHasCanvas: (l: string) => boolean;
  uniqueCanvas: (ix: any, a: string, b: string) => { doc: unknown; fileName: string; notes: number; unresolved: number; capped: boolean; groups: number; saveFolder?: string };
  internalCanvas: (ix: any, path: string, inherit?: string[]) => { doc: unknown; fileName: string; notes: number; unresolved: number; capped: boolean; groups: number; saveFolder?: string; placeholders?: number };
  memberConnectionCanvas: (ix: any, owner: string, key: string, limit?: number) => { doc: unknown; fileName: string; notes: number; unresolved: number; capped: boolean; groups: number; saveFolder?: string };
};
const obsidian = require("obsidian");
const PANEL = "mdse-panel", TABLE = "mdse-table", OLD_VIEW = "mdse-workbench", EXT_VIEW = "mdse-ext-view";
const PARSER_REPORT = "99_System/11_Import/Parser Check.md";
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

async function readVault(app: any, onProgress?: (d: number, t: number) => void, live=false,include?:(path:string)=>boolean): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  const list = app.vault.getMarkdownFiles().filter((f:any)=>!include||include(f.path));
  for (let i = 0; i < list.length; i += 50) {
    const batch=await Promise.all(list.slice(i,i+50).map(async(f:any)=>[f.path,await (live?app.vault.read(f):app.vault.cachedRead(f))] as const));
    for(const [p,t] of batch)files.set(p,t);
    onProgress?.(Math.min(i + 50, list.length), list.length);
    await tick();
  }
  const pc = (!include||include(PARSER_REPORT))?app.vault.getAbstractFileByPath(PARSER_REPORT):null;
  if (pc) files.set(pc.path, await app.vault.cachedRead(pc));
  return files;
}

/** A leaf in the main editor area (not a sidebar), whichever pane has focus now. */
function mainLeaf(app: any): any {
  const recent = app.workspace.getMostRecentLeaf?.(app.workspace.rootSplit);
  if (recent) app.workspace.setActiveLeaf?.(recent, { focus: false });
  return app.workspace.getLeaf("tab");
}

/** Artifacts use editor tabs; reopening a note or Canvas focuses its existing tab. */
async function openArtifact(app: any, file: any): Promise<void> {
  let existing: any = null;
  app.workspace.iterateAllLeaves?.((leaf: any) => {
    if (!existing && leaf.view?.file?.path === file.path) existing = leaf;
  });
  if (existing) { await app.workspace.revealLeaf(existing); return; }
  const leaf = mainLeaf(app);
  await leaf.openFile(file);
  await app.workspace.revealLeaf(leaf);
}

const ensureFolder = async (app: any, dir: string): Promise<void> => {
  let at = "";
  for (const part of dir.split("/").filter(Boolean)) { at = at ? `${at}/${part}` : part; if (!app.vault.getAbstractFileByPath(at)) await app.vault.createFolder(at); }
};
const parseDoc = (text: string): any => { try { const d = JSON.parse(text); return { nodes: d.nodes ?? [], edges: d.edges ?? [], ...d }; } catch { return { nodes: [], edges: [] }; } };
/** Writes a NEW preview canvas (D-0140: a scratch file of its own, so earlier views stay open to compare) and shows it in the main window. Nothing is kept until the person saves. */
async function writePreview(plugin: any, r: { doc: unknown; fileName: string; notes: number; unresolved: number; capped: boolean; groups: number; saveFolder?: string; placeholders?: number }): Promise<string> {
  const app = plugin.app;
  const path=WB.canvasSessionPath(plugin.previewSession,++plugin.previewSeq);
  await plugin.assertScratchCanvas(path,true);
  await ensureFolder(app,WB.PREVIEW_DIR);
  if(app.vault.getAbstractFileByPath(path))throw Error("Preview destination appeared; preserve existing file");
  const file = await app.vault.create(path, JSON.stringify(r.doc, null, 2));
  plugin.preview = { path, fileName: r.fileName, edgeIds: WB.cdEdgeIds(r.doc), saveFolder: r.saveFolder };       // lines the Workbench drew; any other line on the canvas was drawn by the person
  plugin.previews.set(path, plugin.preview);
  await openArtifact(app, file);
  return `Canvas preview opened in the main window, not saved (${r.notes} notes${r.groups ? `, ${r.groups} groups` : ""}${r.unresolved ? `, ${r.unresolved} not in vault` : ""}${r.capped ? ", capped" : ""}). Use Save canvas to keep it.`;
}

/** Copies the preview as it is now (including any rearranging the person did) into the chosen folder, never overwriting. */
async function savePreview(plugin: any, folder: string): Promise<string> {
  const app = plugin.app, rec = plugin.targetPreview(), src = rec ? app.vault.getAbstractFileByPath(rec.path) : null;
  if (!src || !rec) throw new Error("No preview to save. Open a canvas preview first.");
  const base = rec.fileName.replace(/\.canvas$/, "");
  let path = `${folder}/${base}.canvas`;
  for (let i = 2; app.vault.getAbstractFileByPath(path); i++) path = `${folder}/${base} (${i}).canvas`;
  const raw = await app.vault.read(src);
  let doc: any;
  try { doc = JSON.parse(raw); if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges)) throw new Error("invalid Canvas data"); }
  catch { throw new Error("Cannot save an invalid Canvas preview."); }
  // Never publish discovery candidates: retain kept card positions and other Canvas metadata.
  const cleaned = WB.clearDiscovery(doc);
  const saved = await plugin.coordinateWorkspace("save-canvas",async()=>{
    const text=JSON.stringify({ ...doc,nodes:cleaned.nodes,edges:cleaned.edges },null,2);
    if(app.vault.getAbstractFileByPath(path))throw Error("Canvas destination appeared; preview again");
    plugin.assertSavedCanvasPath(path);
    if(plugin.managedCanvasWorkspace()){
      if(!plugin.author)throw Error("Register an author code before saving a shared canvas");
      await plugin.runNoteTransaction("Save canvas "+path,[{path,before:null,after:text}]);
      const file=app.vault.getAbstractFileByPath(path);if(!file)throw Error("Saved canvas not indexed yet; reopen after refresh");return file;
    }
    await ensureFolder(app,folder);return app.vault.create(path,text);
  });
  plugin.settings.lastFolder = folder; await plugin.saveSettings();
  await openArtifact(app, saved);
  return `Saved to ${path}`;
}

class PickModal extends obsidian.FuzzySuggestModal<any> {
  items: any[]; label: (x: any) => string; onPick: (x: any) => void;
  constructor(app: any, placeholder: string, items: any[], label: (x: any) => string, onPick: (x: any) => void) { super(app); this.items = items; this.label = label; this.onPick = onPick; this.setPlaceholder(placeholder); }
  getItems() { return this.items; }
  getItemText(x: any) { return this.label(x); }
  onChooseItem(x: any) { this.onPick(x); }
}

/** Optional second transaction after creating a model note. Neither cancellation nor simply
 * opening this dialog writes SysML. Existing relationship validation owns the actual change. */
class ContextLinkModal extends obsidian.Modal {
  plugin: any; origin: string; created: string;
  constructor(plugin: any, origin: string, created: string) { super(plugin.app); this.plugin = plugin; this.origin = origin; this.created = created; }
  onOpen() {
    const p = this.plugin, el = this.contentEl;
    el.empty();
    el.createEl("h3", { text: "Review a relationship" });
    el.createEl("p", { cls: "setting-item-description",
      text: "The new note is already saved and remains independent. A relationship changes SysML only if you separately preview and apply it." });
    const ix = WB.buildIndex(p.files, { classes: CLASSES }); // Includes the newly created file, without waiting for the async UI refresh.
    const choices = WB.contextLinkChoices(ix, p.files, this.origin, this.created);
    const buttons = el.createDiv({ cls: "modal-button-container" });
    if (!choices.length) {
      el.createEl("p", { text: "No writable native SysML relationship is valid between these two notes. No link was added." });
      buttons.createEl("button", { text: "Done" }).onclick = () => this.close();
      return;
    }
    const titleOf = (path: string): string => ix.notes.get(path)?.title ?? path;
    let selected = "", name = "", mult = "", plan: any = null;
    const info = el.createEl("p", { cls: "setting-item-description" });
    const preview = el.createEl("pre"); preview.style.whiteSpace = "pre-wrap";
    preview.style.maxHeight = "260px"; preview.style.overflow = "auto";
    const choose = new obsidian.Setting(el).setName("Relationship and direction")
      .setDesc("The arrow shows which note owns the native relationship statement.")
      .addDropdown((d: any) => {
        d.addOption("", "Select a relationship…");
        choices.forEach((c: any, i: number) => d.addOption(String(i), titleOf(c.from) + " → " + titleOf(c.to) + " · " + c.label));
        d.setValue("").onChange((v: string) => { selected = v; name = ""; mult = ""; refresh(); });
      });
    const nameSetting = new obsidian.Setting(el).setName("Usage name (optional)")
      .addText((x: any) => x.onChange((v: string) => { name = v; refresh(); }));
    const multSetting = new obsidian.Setting(el).setName("Multiplicity (optional)")
      .addText((x: any) => x.setPlaceholder("e.g. 1..*").onChange((v: string) => { mult = v; refresh(); }));
    const apply = buttons.createEl("button", { text: "Apply relationship", cls: "mod-cta" }); apply.disabled = true;
    buttons.createEl("button", { text: "Leave unlinked" }).onclick = () => this.close();
    const refresh = () => {
      plan = null; apply.disabled = true; preview.setText("");
      const c = selected === "" ? null : choices[Number(selected)];
      nameSetting.settingEl.style.display = c?.inputs.includes("name") ? "" : "none";
      multSetting.settingEl.style.display = c?.inputs.includes("mult") ? "" : "none";
      info.setText(c?.help ?? "Select a valid direction and relationship kind. The new note stays unlinked until Apply.");
      if (!c) return;
      plan = WB.planAddRelationship(ix, p.files, { rel: c.rel, from: c.from, to: c.to,
        name, mult, usageKind: c.usageKind });
      if (plan.problems.length || !plan.writes.length) {
        info.setText(plan.problems[0] ?? "No change can be written."); return;
      }
      const w = plan.writes[0], d = WB.edDiff(w.before, w.after);
      preview.setText([w.path, ...d.removed.map((x: string) => "- " + x),
        ...d.added.map((x: string) => "+ " + x)].join("\n"));
      apply.disabled = false;
    };
    apply.onclick = async () => {
      if (!plan || plan.problems.length) return;
      apply.disabled = true;
      try {
        const res = await p.applyPlan(plan); // Independent, compare-before-write transaction with Undo.
        const notice = document.createDocumentFragment(), undo = document.createElement("button");
        undo.textContent = "Undo"; undo.style.marginLeft = "0.5em";
        undo.onclick = async () => {
          undo.disabled = true;
          try { new obsidian.Notice("MDSE relationship: " + (await res.undo())); }
          catch (e: any) { new obsidian.Notice("MDSE relationship undo failed: " + String(e?.message ?? e), 8000); }
        };
        notice.append("MDSE relationship: " + res.message + " ", undo);
        new obsidian.Notice(notice, 15000);
        this.close();
      } catch (e: any) {
        plan = null; info.setText("Relationship not applied: " + String(e?.message ?? e) + ". Close or select again to preview.");
      }
    };
    void choose; refresh();
  }
}

/** Part lifecycle is a separate, previewed model-metadata change. A superseded part may still
 * be used in old or current assemblies; neither its SysML definition nor usages are edited. */
class PartLifecycleModal extends obsidian.Modal {
  plugin: any; source: string; next: "obsolete" | "current";
  constructor(plugin: any, source: string, next: "obsolete" | "current") {
    super(plugin.app); this.plugin = plugin; this.source = source; this.next = next;
  }
  onOpen() {
    const p = this.plugin, el = this.contentEl, n = p.ix?.notes.get(this.source);
    el.empty();
    el.createEl("h3", { text: "Mark part " + this.next });
    el.createEl("p", { text: (n?.title ?? this.source) + " — lifecycle only. Existing BOMs, usages, model relationships and record status are unchanged." });
    const candidate = p.ix?.edges.filter((e: any) => e.kind === "supersedes" && e.to === this.source).map((e: any) => e.from) ?? [];
    const candidatePath = candidate.length === 1 ? candidate[0] : "";
    let replacement = this.next === "obsolete" ? candidatePath : "";
    if (this.next === "obsolete") {
      new obsidian.Setting(el).setName("Replacement note (optional)").setDesc("If the new part is recorded as superseding this part, it can be referenced here.")
        .addText((x: any) => x.setValue(replacement).onChange((v: string) => { replacement = v.trim(); invalidate(); }));
    }
    const view = el.createEl("pre"); view.style.whiteSpace = "pre-wrap";
    const msg = el.createEl("p"), row = el.createDiv({ cls: "modal-button-container" });
    const see = row.createEl("button", { text: "Preview" });
    const apply = row.createEl("button", { text: "Apply lifecycle", cls: "mod-cta" });
    apply.disabled = true;
    row.createEl("button", { text: "Cancel" }).onclick = () => this.close();
    let plan: any = null;
    const invalidate = () => { plan = null; apply.disabled = true; view.setText(""); msg.setText("Preview required."); };
    invalidate();
    see.onclick = () => {
      plan = WB.planPartLifecycle(p.ix, p.files, this.source, this.next, replacement || undefined);
      if (plan.problems.length) { msg.setText(plan.problems.join("; ")); apply.disabled = true; return; }
      view.setText(plan.writes.map((w: any) => w.path + "\n\n" + w.after).join("\n\n"));
      msg.setText(plan.summary); apply.disabled = false;
    };
    apply.onclick = async () => {
      if (!plan || plan.problems.length) return;
      apply.disabled = true;
      try {
        const result = await p.applyPlan(plan);
        new obsidian.Notice("MDSE: " + result.message, 8000);
        this.close();
      } catch (e: any) { msg.setText(String(e?.message ?? e)); see.disabled = false; }
    };
  }
}


/** Number administration is a contextual Workbench dialog, not a new editor tab.
 * Draft policy edits are safe; approval remains a separate controlled governance action. */
class NumberingModal extends obsidian.Modal {
  plugin: any;
  constructor(plugin: any) { super(plugin.app); this.plugin = plugin; }
  onOpen() {
    const p = this.plugin, el = this.contentEl;
    el.empty(); el.createEl("h3", { text: "MDSE number register" });
    let policy: any, entries: any[];
    try {
      policy = WB.parseNumberPolicy(p.files.get(WB.NUMBER_POLICY_PATH));
      entries = WB.parseNumberRegister(p.files.get(WB.NUMBER_REGISTER_PATH));
    } catch (err: any) {
      el.createEl("p", { text: "Numbering data needs review: " + String(err?.message ?? err) });
      return;
    }
    el.createEl("p", { cls: "setting-item-description", text:
      policy.status === "draft" ? "The part-number start is NOT approved. The previous candidate is retained only for compatibility; numbered part creation is blocked." :
      "An approved range is configured. Issuance remains vault-local and requires enterprise reconciliation before production." });
    const issued = entries.filter((e: any) => e.status === "issued");
    const voided = entries.filter((e: any) => e.status === "voided");
    const reserved = entries.filter((e: any) => e.status === "reserved");
    const findings = WB.auditNumbers(p.files);
    el.createEl("p", { text: "Policy: " + policy.status.toUpperCase() +
      " · Issued: " + issued.length + " · Reserved: " + reserved.length + " · Voided: " + voided.length +
      " · Review: " + findings.length });
    el.createEl("p", { text: "Next ECO candidate: " + WB.nextEcoNumberFromFiles(p.files, new Date()) +
      " · Next part candidate: " + WB.nextPartNumberFromFiles(p.files) });
    if(p.ix){
      const requests=WB.listNewNumberRequests(p.ix,p.files);
      el.createEl("h4",{text:"PN requests in this working vault ("+requests.length+")"});
      el.createEl("p",{cls:"setting-item-description",text:"Working inventory only. Reconcile to protected main and use the single authorized online allocation lane. Open the concept note to review and preview its assignment."});
      const requestList=el.createDiv();requestList.style.maxHeight="240px";requestList.style.overflow="auto";
      for(const r of requests){
        const row=requestList.createDiv();row.createDiv({text:r.state.reference+" · "+(r.state.draft?.title??r.rec.flowId)+" · "+r.state.status+" · "+r.state.detail});
        for(const [path,label] of [[r.path,"Open NEW record"],...(r.state.draft?[[r.state.draft.path,"Open concept note"]]:[])]){
          row.createEl("button",{text:label}).onclick=async()=>{const file=p.app.vault.getAbstractFileByPath(path);if(file)await mainLeaf(p.app).openFile(file);};
        }
      }
    }
    let start = policy.partStart, end = policy.partEnd, plan: any = null;
    const preview = el.createEl("pre"); preview.style.whiteSpace = "pre-wrap";
    preview.style.maxHeight = "200px"; preview.style.overflow = "auto";
    const status = el.createEl("p", { cls: "setting-item-description" });
    new obsidian.Setting(el).setName("Candidate start").setDesc("Not a released part number.")
      .addText((x: any) => x.setValue(start).onChange((v: string) => { start = v.trim(); plan = null; preview.setText(""); }));
    new obsidian.Setting(el).setName("Candidate end").setDesc("Inclusive capacity limit.")
      .addText((x: any) => x.setValue(end).onChange((v: string) => { end = v.trim(); plan = null; preview.setText(""); }));
    const actions = el.createDiv({ cls: "modal-button-container" });
    actions.createEl("button", { text: "Preview draft policy" }).onclick = () => {
      try {
        const before = p.files.get(WB.NUMBER_POLICY_PATH) ?? null;
        const after = WB.renderNumberPolicy({ partStart: start, partEnd: end, status: "draft" });
        plan = { summary: "Set draft part-number candidate range; no controlled numbers issued.",
          writes: [{ path: WB.NUMBER_POLICY_PATH, before, after }], problems: [] };
        preview.setText(WB.NUMBER_POLICY_PATH + "\n\n" + after);
        status.setText("Preview only: this does not approve or issue any part number.");
      } catch (err: any) { plan = null; status.setText("Invalid range: " + String(err?.message ?? err)); }
    };
    actions.createEl("button", { text: "Apply draft policy" }).onclick = async () => {
      if (!plan) { status.setText("Preview a valid draft policy first."); return; }
      try {
        const result = await p.applyPlan(plan);
        status.setText(result.message + " Changes can be undone with the standard Workbench Undo.");
        const undo = actions.createEl("button", { text: "Undo draft policy change" });
        undo.onclick = async () => {
          try { status.setText(await result.undo()); undo.remove(); }
          catch (err: any) { status.setText("Undo blocked: " + String(err?.message ?? err)); }
        };
        plan = null;
      } catch (err: any) { status.setText("Apply failed: " + String(err?.message ?? err)); plan = null; }
    };
    if (findings.length) {
      el.createEl("h4", { text: "Reconciliation review (" + findings.length + ")" });
      for (const f of findings.slice(0, 25)) el.createDiv({ cls: "setting-item-description",
        text: f.issue + " · " + f.kind + " " + f.number + " · " + f.path });
      if (findings.length > 25) el.createDiv({ cls: "setting-item-description",
        text: "First 25 issues shown; use number-register audit for the full list." });
    }
    const recent = entries.slice(-30).reverse();
    if (recent.length) {
      el.createEl("h4", { text: "Recent allocation history" });
      for (const e of recent) el.createDiv({ cls: "setting-item-description",
        text: e.kind.toUpperCase() + " " + e.number + " · " + e.status + " · " + e.path +
          " · " + e.by + " · " + e.at.slice(0, 10) });
    } else el.createDiv({ cls: "setting-item-description",
      text: "No controlled allocations recorded in this vault yet. A register is created when a new numbered record is applied." });
    actions.createEl("button", { text: "Open number register" }).onclick = async () => {
      const file = p.app.vault.getAbstractFileByPath(WB.NUMBER_REGISTER_PATH);
      if (!file) { status.setText("No allocations yet; the register has not been created."); return; }
      await mainLeaf(p.app).openFile(file);
    };
  }
}

/** A preview-first workflow creation dialog. New model notes reuse planAddElement/applyPlan.
 * Ordinary notes are plain Markdown and do not become SysML elements implicitly. */
class QuickCreateModal extends obsidian.Modal {
  plugin: any; template: any; origin: string;
  constructor(plugin: any, template: any, origin: string) { super(plugin.app); this.plugin = plugin; this.template = template; this.origin = origin; }
  onOpen() {
    const p = this.plugin, t = this.template, el = this.contentEl;
    el.empty(); el.createEl("h3", { text: "New " + t.label });
    el.createEl("p", { cls: "setting-item-description",
      text: t.kind === "plain" ? "Ordinary Markdown: no governed ID, UID, SysML model element or automatic relationship." :
        "Governed model record: uses the existing identity and SysML creation plan, with preview and undo." });
    const originFolder = p.ix?.notes.get(this.origin)?.folder ?? "";
    const today = new Date(), dateLabel = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
    let title = t.id === "daily" ? dateLabel : t.id === "part-replacement" ? (p.ix?.notes.get(this.origin)?.title ?? "") + " Replacement" : "", folder = originFolder, detail = "", partNumber = "",numberAuthority=false;
    new obsidian.Setting(el).setName("Name").addText((x: any) =>
      x.setPlaceholder("New note title").setValue(title).onChange((v: string) => { title = v; invalidate(); }));
    new obsidian.Setting(el).setName("Folder").setDesc("Vault-relative path; leave blank for the vault root.")
      .addText((x: any) => x.setValue(folder).onChange((v: string) => { folder = v; invalidate(); }));
    if (t.id === "part-replacement") new obsidian.Setting(el).setName("New part number")
      .setDesc("Leave blank for concept work. Only the serialized online coordinator may enter the next permanent PN.")
      .addText((x: any) => x.setPlaceholder("New PN").setValue(partNumber).onChange((v: string) => { partNumber = v; invalidate(); }));
    if(t.id==="part"||t.id==="part-replacement")new obsidian.Setting(el).setName("Numbering coordinator confirmation")
      .setDesc("Only check for a permanent PN in the serialized online authority lane. A connection alone does not establish authority.")
      .addToggle((x:any)=>x.setValue(false).onChange((v:boolean)=>{numberAuthority=v;invalidate();}));
    if (t.kind === "governed") new obsidian.Setting(el).setName(t.id === "part-replacement" ? "What is changing? (required)" : "Description / requirement text")
      .addTextArea((x: any) => x.setValue(detail).onChange((v: string) => { detail = v; invalidate(); }));
    const preview = el.createEl("pre"); preview.style.whiteSpace = "pre-wrap";
    preview.style.maxHeight = "260px"; preview.style.overflow = "auto";
    const status = el.createEl("p", { cls: "setting-item-description" });
    const relationshipPreview = el.createDiv();
    relationshipPreview.style.maxHeight = "220px"; relationshipPreview.style.overflow = "auto";
    const buttons = el.createDiv({ cls: "modal-button-container" });
    const see = buttons.createEl("button", { text: "Preview" });
    const apply = buttons.createEl("button", { text: "Create", cls: "mod-cta" }); apply.disabled = true;
    buttons.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());
    let plan: any = null;
    function invalidate() { plan = null; apply.disabled = true; preview.setText(""); relationshipPreview.empty(); status.setText("Preview required before creating."); }
    invalidate();
    see.addEventListener("click", () => {
      if((t.id==="part"||t.id==="part-replacement"&&partNumber.trim())&&!numberAuthority){invalidate();status.setText("Use number pending for concept work, or confirm the designated online numbering coordinator.");return;}
      const existing = new Set<string>([...p.files.keys(), ...[...p.ix.notes.keys()]]);
      plan = t.kind === "plain" ? WB.planPlainNote(t, title, folder, existing) : t.id === "part"
        ? WB.planCreateNumberedPart(p.ix, p.files, CLASSES, { title, folder, text: detail, author: p.author }) : t.id === "part-unassigned"
        ? WB.planCreateUnnumberedPart(p.ix, CLASSES, { title, folder, text: detail, author: p.author }) : t.id === "eco"
        ? WB.planCreateNumberedEco(p.ix, p.files, CLASSES, { title, folder, text: detail, author: p.author }) : t.id === "part-replacement"
        ? WB.planReplacePart(p.ix, p.files, CLASSES, this.origin, { title, folder, change: detail, partNumber, author: p.author })
        : WB.planAddElement(p.ix, CLASSES, { type: t.type, subtype: t.subtype ?? "", title, folder, text: detail, author: p.author });
      relationshipPreview.empty();
      if (plan.problems.length) {
        status.setText(plan.problems.join("; ")); preview.setText(""); apply.disabled = true; return;
      }
      preview.setText(plan.writes[0]?.path + "\n\n" + plan.writes[0]?.after);
      if (t.kind === "governed" && t.id !== "part-replacement") {
        const proposals = WB.previewContextLinks(p.ix, p.files, this.origin, plan);
        relationshipPreview.createEl("h4", { text: "Potential relationships — preview only" });
        relationshipPreview.createEl("p", { cls: "setting-item-description", text: proposals.message });
        for (const c of proposals.choices.slice(0, 12)) {
          const source = c.from === this.origin ? "Selected element" : "New element";
          const target = c.to === this.origin ? "Selected element" : "New element";
          relationshipPreview.createEl("div", { text: source + " → " + target + " · " + c.label });
        }
        if (proposals.choices.length > 12)
          relationshipPreview.createEl("p", { cls: "setting-item-description", text: "And " + (proposals.choices.length - 12) + " more valid options after creation." });
      }
      status.setText(plan.summary); apply.disabled = false;
    });
    apply.addEventListener("click", async () => {
      if (!plan || plan.problems.length) return;
      apply.disabled = true; see.disabled = true;
      try {
        const createdPath = plan.writes[0].path;
        const result = await p.applyPlan(plan);
        const file = p.app.vault.getAbstractFileByPath(createdPath);
        if (file) await mainLeaf(p.app).openFile(file);
        const notice = document.createDocumentFragment(), undoButton = document.createElement("button");
        undoButton.textContent = "Undo"; undoButton.style.marginLeft = "0.5em";
        undoButton.onclick = async () => {
          undoButton.disabled = true;
          try { new obsidian.Notice("MDSE: " + (await result.undo())); }
          catch (err: any) { new obsidian.Notice("MDSE: undo failed: " + String(err?.message ?? err), 8000); }
        };
        notice.append("MDSE: " + result.message + " ", undoButton);
        new obsidian.Notice(notice, 15000);
        // Creating the note is complete. Link approval, if offered, is a separate operation.
        relationshipPreview.empty(); // Replace hypothetical candidates with the actual post-creation validation.
        const linkOptions = t.kind === "governed" && t.id !== "part-replacement" && p.ix?.notes.has(this.origin)
          ? WB.contextLinkChoices(WB.buildIndex(p.files, { classes: CLASSES }), p.files, this.origin, createdPath) : [];
        if (!linkOptions.length) { this.close(); return; }
        preview.setText("Created: " + createdPath + "\n\nNo SysML relationship has been added.");
        status.setText("You may leave this note independent or separately review a native relationship to " +
          (p.ix.notes.get(this.origin)?.title ?? this.origin) + ".");
        buttons.replaceChildren();
        buttons.createEl("button", { text: "Review relationship…", cls: "mod-cta" }).onclick = () => {
          this.close(); new ContextLinkModal(p, this.origin, createdPath).open();
        };
        buttons.createEl("button", { text: "Done — leave unlinked" }).onclick = () => this.close();
      } catch (err: any) {
        status.setText("Could not create: " + String(err?.message ?? err) + ". Preview again.");
        plan = null; see.disabled = false;
      }
    });
  }
}

/** D-0161: a canvas of more than 50 elements warns and asks for a limit of up to 212. Closing without choosing cancels the canvas. */
class LimitModal extends obsidian.Modal {
  count: number; settle: (n: number | null) => void; chosen = false;
  constructor(app: any, count: number, settle: (n: number | null) => void) { super(app); this.count = count; this.settle = settle; }
  onOpen() {
    const el = this.contentEl; el.empty();
    el.createEl("h3", { text: "Large canvas" });
    el.createEl("p", { text: WB.canvasLimitMessage(this.count) });
    let value = String(WB.canvasLimitDefault(this.count));
    const msg = el.createEl("p", { cls: "setting-item-description" });
    new obsidian.Setting(el).setName("Limit of elements").setDesc(`1 to ${WB.CANVAS_LIMIT_MAX}`).addText((t: any) => { t.setValue(value).onChange((v: string) => { value = v; }); });
    const bar = el.createDiv({ cls: "modal-button-container" }), go = bar.createEl("button", { text: "Create canvas", cls: "mod-cta" }), no = bar.createEl("button", { text: "Cancel" });
    go.addEventListener("click", () => { const n = WB.parseCanvasLimit(value); if (n === null) { msg.setText(`Enter a whole number from 1 to ${WB.CANVAS_LIMIT_MAX}.`); return; } this.chosen = true; this.settle(n); this.close(); });
    no.addEventListener("click", () => this.close());
  }
  onClose() { this.contentEl.empty(); if (!this.chosen) this.settle(null); }
}

/** The dropdown a drawn canvas line opens (D-0043): the relationship kinds the two notes allow, the inputs that kind takes, and the diff. Closing without Apply cancels. */
class RelateModal extends obsidian.Modal {
  plugin: any; line: { from: string; to: string }; settle: (r: { plan: any; label: string } | null) => void; result: { plan: any; label: string } | null = null;
  constructor(app: any, plugin: any, line: { from: string; to: string }, settle: (r: { plan: any; label: string } | null) => void) { super(app); this.plugin = plugin; this.line = line; this.settle = settle; }
  onOpen() {
    const p = this.plugin, ix = p.ix, { from, to } = this.line, el = this.contentEl;
    const choices = WB.cdChoices(ix, p.files, from, to).filter((c) => c.ok);
    const st = { rel: choices[0]!.rel.id, name: "", mult: "", dir: "" };
    const cur = () => choices.find((c) => c.rel.id === st.rel)!;
    el.empty();
    el.createEl("h3", { text: "New relationship" });
    el.createEl("p", { text: `${ix.notes.get(from).title}  →  ${ix.notes.get(to).title}` });
    const other = WB.cdOtherWay(ix, p.files, from, to);
    if (other.length) el.createEl("p", { cls: "setting-item-description", text: `Drawn the other way, this line could be: ${other.join("; ")}. Cancel and draw it from the other card if that is what you meant.` });
    new obsidian.Setting(el).setName("Relationship").setDesc("Only the kinds these two notes allow are listed.").addDropdown((d: any) => {
      for (const c of choices) d.addOption(c.rel.id, c.rel.label);
      d.setValue(st.rel).onChange((v: string) => { st.rel = v; st.name = ""; st.mult = ""; st.dir = ""; inputs(); show(); });
    });
    const help = el.createEl("p", { cls: "setting-item-description" }), box = el.createDiv(), pre = el.createEl("pre"), bar = el.createDiv({ cls: "modal-button-container" });
    pre.style.whiteSpace = "pre-wrap"; pre.style.maxHeight = "14em"; pre.style.overflow = "auto";
    const apply = bar.createEl("button", { text: "Apply", cls: "mod-cta" }), cancel = bar.createEl("button", { text: "Cancel" });
    let plan: any = null;
    const inputs = () => {
      box.empty(); const c = cur(); help.setText(c.rel.help);
      if (c.rel.inputs.includes("name")) new obsidian.Setting(box).setName("Name").setDesc("Optional. Blank takes the target's name.").addText((t: any) => t.setValue(st.name).onChange((v: string) => { st.name = v; show(); }));
      if (c.rel.inputs.includes("mult")) new obsidian.Setting(box).setName("Quantity").setDesc("Optional, like 4 or 0..1 or 1..*.").addText((t: any) => t.setValue(st.mult).onChange((v: string) => { st.mult = v; show(); }));
      if (c.rel.inputs.includes("dir") && c.usageKind === "item") new obsidian.Setting(box).setName("Direction").addDropdown((d: any) => { d.addOption("", "none"); for (const x of ["in", "out", "inout"]) d.addOption(x, x); d.setValue(st.dir).onChange((v: string) => { st.dir = v; show(); }); });
    };
    const show = () => {
      plan = WB.planAddRelationship(ix, p.files, { rel: st.rel, from, to, name: st.name, mult: st.mult, usageKind: cur().usageKind, dir: st.dir });
      const w = plan.writes[0];
      if (plan.problems.length || !w) { pre.setText(plan.problems[0] ?? "Nothing to write."); apply.disabled = true; return; }
      const d = WB.edDiff(w.before, w.after);
      pre.setText([`${w.path}`, ...d.removed.map((l: string) => `- ${l}`), ...d.added.map((l: string) => `+ ${l}`)].join("\n")); apply.disabled = false;
    };
    apply.onclick = () => { if (plan && !plan.problems.length) { this.result = { plan, label: cur().rel.label }; this.close(); } };
    cancel.onclick = () => this.close();
    inputs(); show();
  }
  onClose() { this.contentEl.empty(); this.settle(this.result); }
}

class MdseSettingTab extends obsidian.PluginSettingTab {
  plugin: any;
  constructor(app: any, plugin: any) { super(app, plugin); this.plugin = plugin; }
  display() {
    this.containerEl.empty();
    new obsidian.Setting(this.containerEl).setName("Default folder for saved canvases").setDesc("Canvas previews are never kept automatically. Save canvas offers this folder first, then your recent and project folders.")
      .addText((t: any) => t.setPlaceholder(WB.SAVED_DIR).setValue(this.plugin.settings.defaultFolder).onChange(async (v: string) => { this.plugin.settings.defaultFolder = v.trim().replace(/\/+$/, "") || WB.SAVED_DIR; await this.plugin.saveSettings(); }));
    new obsidian.Setting(this.containerEl).setName("Open Workbench in a pop-out window")
      .setDesc("Use a separate Obsidian window for the Workbench. The regular command follows this preference; the explicit pop-out command always requests a window.")
      .addToggle((t: any) => t.setValue(this.plugin.settings.popout).onChange(async (v: boolean) => { this.plugin.settings.popout = v; await this.plugin.saveSettings(); }));
    new obsidian.Setting(this.containerEl).setName("Personal database owner code").setDesc("Use a unique personal lowercase code. Stored in local plugin settings; not authenticated. Never share a code with another engineer.")
      .addText((t:any)=>t.setPlaceholder("engineer-code").setValue(this.plugin.settings.dbOwner).setDisabled(!!this.plugin.personal?.uid).onChange(async(v:string)=>{this.plugin.settings.dbOwner=v.trim();await this.plugin.saveSettings();}));
    new obsidian.Setting(this.containerEl).setName("Git collaboration monitor").setHeading();
    let remote=this.plugin.settings.syncRemote, branch=this.plugin.settings.syncBranch, seconds=String(this.plugin.settings.syncSeconds), enabled=this.plugin.settings.syncEnabled, publicationRoots=this.plugin.settings.syncRoots, extensions=this.plugin.settings.syncExtensions;
    new obsidian.Setting(this.containerEl).setName("Git remote name").setDesc("Use a trusted configured remote, not a URL.").addText((t:any)=>t.setValue(remote).onChange((v:string)=>{remote=v.trim();}));
    new obsidian.Setting(this.containerEl).setName("Shared Git branch").setDesc("Exact branch name; never inferred.").addText((t:any)=>t.setValue(branch).onChange((v:string)=>{branch=v.trim();}));
    new obsidian.Setting(this.containerEl).setName("Check interval (seconds)").addText((t:any)=>t.setValue(seconds).onChange((v:string)=>{seconds=v;}));
    new obsidian.Setting(this.containerEl).setName("Periodic read-only checks").setDesc("Opt in to remote observation; no automatic commit, pull or push.").addToggle((t:any)=>t.setValue(enabled).onChange((v:boolean)=>{enabled=v;}));
    new obsidian.Setting(this.containerEl).setName("Review publication roots").setDesc("Explicit vault-relative folders, separated by semicolons. No roots are assumed.").addText((t:any)=>t.setValue(publicationRoots).onChange((v:string)=>{publicationRoots=v;}));
    new obsidian.Setting(this.containerEl).setName("Review publication extensions").setDesc("Explicit extensions separated by commas, for example .md,.pdf. Scope checks do not scan file contents.").addText((t:any)=>t.setValue(extensions).onChange((v:string)=>{extensions=v;}));
    new obsidian.Setting(this.containerEl).setName("Apply collaboration settings").addButton((b:any)=>b.setButtonText("Apply").onClick(async()=>{
      try{await this.plugin.setSyncSettings(remote,branch,Number(seconds),enabled,publicationRoots,extensions);new obsidian.Notice("MDSE: collaboration settings saved.");}catch(e:any){new obsidian.Notice("MDSE: "+String(e?.message??e),8000);}
    }));
    // D-0173: the folders on this computer where drawings and datasheets are kept. Kept in this plugin's settings, which Git ignores.
    new obsidian.Setting(this.containerEl).setName("External file folders").setHeading();
    this.containerEl.createEl("p", { cls: "setting-item-description", text: "PDM and SharePoint files stay in their owning locations. Use the same logical root ID and folder boundary on every computer. Verified revision-controlled drawings display inline; supporting documents open as links. Desktop only." });
    const mapInput=this.containerEl.createEl("input",{attr:{type:"file",accept:".json"}});
    new obsidian.Setting(this.containerEl).setName("Load workspace location map").setDesc("Select the private Workspace Location Manager JSON for this vault. Review and apply paths together; existing custom roots are retained. Regenerate and reload after moving the workspace.").addButton((b:any)=>b.setButtonText("Review and apply map").onClick(async()=>{
      try{
        const file=mapInput.files?.[0],a=this.plugin.app.vault.adapter;
        if(!file||file.size>1024*1024||typeof a.getBasePath!=="function")throw Error("Select a location map (up to 1 MiB) in a desktop vault.");
        const uid=WB.workspaceVaultUid(await a.read(".vault.yaml"));
        const raw=JSON.parse(await file.text()),ids=WB.portableDocumentRootIds(raw,uid),map=WB.desktopMappedLocations(raw,uid,a.getBasePath(),ids);
        const old=this.plugin.settings.extRoots,retained=old.filter((r:any)=>!ids.includes(r.name));
        WB.validateRetainedDocumentRoots(raw,uid,retained);
        if(!window.confirm("Apply these local mapped roots?\n"+ids.map((id:string)=>id+" → "+map.get(id)).join("\n")+"\nRetained separate custom roots: "+(retained.map((r:any)=>r.name).join(", ")||"none")+"\nNo files are copied or moved."))return;
        if(WB.workspaceVaultUid(await a.read(".vault.yaml"))!==uid||this.plugin.settings.extRoots!==old)throw Error("Vault or settings changed; review again.");
        this.plugin.settings.extRoots=[...ids.map((id:string)=>({name:id,kind:{...WB.PORTABLE_DOCUMENT_ROOTS,...WB.PORTABLE_OPTIONAL_DOCUMENT_ROOTS}[id],path:map.get(id)})),...retained];
        try{await this.plugin.saveSettings();}catch(e){this.plugin.settings.extRoots=old;throw e;}
        this.plugin.extCache.clear();this.display();new obsidian.Notice("MDSE: local location map applied.");
      }catch(e:any){new obsidian.Notice("MDSE: location map held: "+String(e?.message??e),10000);}
    }));
    new obsidian.Setting(this.containerEl).setName("Verify shared document references").setDesc("Audit the recorded sources using this computer’s mappings; no vault changes.").addButton((b:any)=>b.setButtonText("Verify links").onClick(()=>void this.plugin.auditExternalDocuments().catch((e:any)=>new obsidian.Notice(String(e?.message??e),8000))));
    const roots: any[] = this.plugin.settings.extRoots;
    roots.forEach((r: any, i: number) => {
      new obsidian.Setting(this.containerEl).setName(r.name).setDesc(r.kind === "drawing" ? "Drawings (for example the PDM vault folder)" : r.kind === "datasheet" ? "Datasheets" : "Engineering documents")
        .addText((t: any) => t.setPlaceholder((globalThis as any).process?.platform === "win32" ? "C:\\PDM\\Drawings" : "/Volumes/PDM/Drawings").setValue(r.path).onChange(async (v: string) => { r.path = v.trim(); this.plugin.extCache.delete(r.name); await this.plugin.saveSettings(); }))
        .addExtraButton((b: any) => b.setIcon("trash").setTooltip("Remove this folder").onClick(async () => { roots.splice(i, 1); this.plugin.extCache.delete(r.name); await this.plugin.saveSettings(); this.display(); }));
    });
    new obsidian.Setting(this.containerEl).setName("File cache on this computer").setDesc(`Legacy local cache (${mdseLocalDir()}); no longer used to display registered sources. Clear it if desired.`)
      .addText((t: any) => t.setValue(String(this.plugin.settings.extCacheGb)).onChange(async (v: string) => { const n = Number(v); if (n > 0) { this.plugin.settings.extCacheGb = n; await this.plugin.saveSettings(); } }))
      .addButton((b: any) => b.setButtonText("Clear cache").onClick(async () => { try { await this.plugin.fileCacheClear(); new obsidian.Notice("MDSE: file cache cleared."); } catch (e: any) { new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000); } }));
    let nm = "", kd = "datasheet";
    new obsidian.Setting(this.containerEl).setName("Add a folder").setDesc("A name the notes will use (letters, digits, - and _), and what it holds.")
      .addText((t: any) => t.setPlaceholder("pdm-datasheets").onChange((v: string) => { nm = v.trim(); }))
      .addDropdown((d: any) => d.addOption("datasheet", "Datasheets").addOption("drawing", "Drawings").addOption("document", "Engineering documents").setValue(kd).onChange((v: string) => { kd = v; }))
      .addButton((b: any) => b.setButtonText("Add").onClick(async () => {
        if (!/^[A-Za-z0-9_-]+$/.test(nm) || !WB.portableDocumentRootAllowed(nm) || roots.some((r: any) => r.name.toLowerCase() === nm.toLowerCase())) { new obsidian.Notice("MDSE: give the folder a new name of letters, digits, - and _."); return; }
        roots.push({ name: nm, kind: kd, path: "" }); await this.plugin.saveSettings(); this.display();
      }));
  }
}

/* ---- D-0173: external files (drawings, datasheets) ---- */
function extRootsFrom(v: unknown): any[] {
  const ok = Array.isArray(v) ? v.filter((r: any) => r && typeof r.name === "string" && WB.EXT_KINDS.includes(r.kind)).map((r: any) => ({ name: r.name, kind: r.kind, path: String(r.path ?? "") })) : [];
  for (const d of WB.DEFAULT_EXT_ROOTS) if (!ok.some((r: any) => r.name === d.name)) ok.push({ ...d });
  return ok;
}
const nodeFs = (): any => (obsidian.Platform?.isDesktopApp ? require("fs") : null);
/** The absolute path of a file below a root, or null when the path would leave the root. */
function extAbs(root: string, file: string): string | null {
  const path = require("path"), base = path.resolve(root), abs = path.resolve(base, ...file.split("/"));
  return abs === base || abs.startsWith(base + path.sep) ? abs : null;
}
async function sha256File(abs: string): Promise<string> {
  const crypto = require("crypto"), fs = require("fs");
  return await new Promise((ok, fail) => { const hsh = crypto.createHash("sha256"), st = fs.createReadStream(abs); st.on("data", (c: any) => hsh.update(c)); st.on("error", fail); st.on("end", () => ok(hsh.digest("hex"))); });
}
/** D-0210: the folder this computer keeps MDSE caches in, outside every vault (WKB-085, WKB-086). */
function mdseLocalDir(): string {
  const os = require("os"), path = require("path"), proc = (globalThis as any).process;
  const base = proc.env.LOCALAPPDATA || (proc.platform === "darwin" ? path.join(os.homedir(), "Library", "Caches") : proc.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache"));
  return path.join(base, "MDSE");
}
async function readLocalJson(file: string): Promise<any> { try { return JSON.parse(await require("fs").promises.readFile(file, "utf8")); } catch { return null; } }
async function writeLocalJson(file: string, value: unknown): Promise<void> {
  const fsp = require("fs").promises, path = require("path"); await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + "." + (globalThis as any).process.pid + "." + Date.now() + ".tmp"; await fsp.writeFile(tmp, JSON.stringify(value)); await fsp.rename(tmp, file);
}
/** WKB-085: the folder listing kept on this computer, refreshed by changed folders only (all folders on Rescan). */
async function scanExtRoot(rootName: string, dir: string, full: boolean, onProgress: (n: number) => void): Promise<{ entries: any[]; capped: boolean; read: number; reused: number }> {
  const fsp = require("fs").promises, path = require("path"), crypto = require("crypto");
  const key = crypto.createHash("sha256").update(path.resolve(dir).toLowerCase()).digest("hex").slice(0, 32), file = path.join(mdseLocalDir(), "listings", key + ".json");
  const prev = full ? null : await readLocalJson(file);
  const abs = (rel: string) => (rel ? path.join(dir, ...rel.split("/")) : dir);
  const host = {
    stat: async (rel: string) => { try { const st = await fsp.stat(abs(rel)); return st.isDirectory() ? { mtime: Math.round(st.mtimeMs) } : null; } catch { return null; } },
    list: async (rel: string) => (await fsp.readdir(abs(rel), { withFileTypes: true })).filter((it: any) => it.isDirectory() || it.isFile()).map((it: any) => ({ name: it.name, dir: it.isDirectory() })),
  };
  const got = await WB.scanExtTree(host, rootName, prev?.version === 1 && prev.root === rootName ? prev : null, { full, onProgress: async (n: number) => { onProgress(n); await tick(); } });
  if (!got.capped) await writeLocalJson(file, got.tree).catch(() => undefined);
  return { entries: got.entries, capped: got.capped, read: got.read, reused: got.reused };
}
/** Notice text with an Undo button. */
function undoNotice(message: string, undo: () => Promise<string>): void {
  const frag = document.createDocumentFragment(), sp = document.createElement("span"), b = document.createElement("button");
  sp.textContent = "MDSE: " + message + " "; b.textContent = "Undo"; frag.append(sp, b);
  const n = new obsidian.Notice(frag, 12000);
  b.onclick = () => { n.hide?.(); undo().then((m) => new obsidian.Notice("MDSE: " + m), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)); };
}

/** Search the folders of one kind and add the chosen file to a note: pick, preview, Apply (with Undo). */
class ExtFileModal extends obsidian.Modal {
  plugin: any; notePath: string; kind: string; o: { flowId?: string; rev?: string }; done: (r: any) => void; result: any = null; scope = "kind"; shown = 100;
  constructor(app: any, plugin: any, notePath: string, kind: string, o: { flowId?: string; rev?: string }, done: (r: any) => void) {
    super(app); this.plugin = plugin; this.notePath = notePath; this.kind = kind; this.o = o; this.done = done;
  }
  onOpen() { this.draw(""); }
  onClose() { this.contentEl.empty(); this.done(this.result); }
  async draw(text: string, force = false) {
    const el = this.contentEl; el.empty();
    const note = this.plugin.files.get(this.notePath) ?? "", target = WB.extTargetOf(this.notePath, note), rev = this.o.rev || target.rev;
    el.createEl("h3", { text: `Add a ${this.kind} to ${this.notePath.slice(this.notePath.lastIndexOf("/") + 1).replace(/\.md$/, "")}` });
    const row = el.createDiv({ cls: "mdse-ext-row" });
    const kindSel = row.createEl("select"); for (const k of WB.EXT_KINDS) kindSel.createEl("option", { value: k, text: k === "drawing" ? "Drawings" : k === "datasheet" ? "Datasheets" : "Documents" }); kindSel.value = this.kind;
    kindSel.onchange = () => { this.kind = kindSel.value; this.shown = 100; this.draw(inp.value); };
    const scopeSel = row.createEl("select"); scopeSel.createEl("option", { value: "kind", text: "Folders of this kind" }); scopeSel.createEl("option", { value: "all", text: "All folders" }); scopeSel.value = this.scope;
    scopeSel.onchange = () => { this.scope = scopeSel.value; this.shown = 100; this.draw(inp.value); };
    const inp = row.createEl("input", { type: "text", placeholder: `Search the file names (empty: part number ${target.pn || "—"})` }); inp.value = text; inp.style.width = "60%";
    const pairs=WB.manufacturerPartsOf(note);
    if(pairs.length){const coverage=WB.manufacturerDocumentCoverage(note,WB.extRefsOf(note).map((x:any)=>x.ref));const d=el.createEl("details");d.createEl("summary",{text:"Manufacturer document coverage · "+coverage.filter((x:any)=>x.refs.length===0).length+" not explicitly covered"});for(const c of coverage)d.createEl("p",{text:[c.part.manufacturer||"(manufacturer unknown)",c.part.mpn].join(" / ")+" — "+(c.refs.length?c.refs.length+" recorded link(s)":"Missing reviewed supporting document")});}

    if(pairs.length){const mp=row.createEl("select");mp.createEl("option",{value:"",text:"Search by manufacturer PN…"});for(const [i,p] of pairs.entries())mp.createEl("option",{value:String(i),text:[p.manufacturer||"(manufacturer unknown)",p.mpn].join(" / ")});mp.onchange=()=>{const p=pairs[Number(mp.value)];if(mp.value!==""&&p){this.shown=100;this.kind="datasheet";void this.draw(p.mpn);}};}
    const go = row.createEl("button", { text: "Search" }), again = row.createEl("button", { text: "Rescan folders" });
    go.onclick = () => { this.shown = 100; this.draw(inp.value); }; inp.onkeydown = (e: KeyboardEvent) => { if (e.key === "Enter") { this.shown = 100; this.draw(inp.value); } };
    again.onclick = () => this.draw(inp.value, true);
    const status = el.createDiv({ cls: "setting-item-description" }), list = el.createDiv();
    const roots = this.plugin.settings.extRoots.filter((r: any) => WB.portableDocumentRootAllowed(r.name) && (this.scope === "all" || r.kind === this.kind));
    if (!nodeFs()) { status.setText("Adding external files needs the desktop app."); return; }
    const unset = roots.filter((r: any) => !r.path);
    if (!roots.length || unset.length === roots.length) { status.setText(`No ${this.kind} folder is set on this computer. Set it in Settings → MDSE Workbench → External file folders.`); return; }
    let entries: any[] = [], capped: string[] = [];
    for (const r of roots.filter((x: any) => x.path)) {
      const got = await this.plugin.extEntries(r, force, (n: number) => status.setText(`Reading ${r.name}: ${n.toLocaleString()} files…`));
      if (got.error) { status.setText(`${r.name}: ${got.error}`); continue; }
      entries = entries.concat(got.entries); if (got.capped) capped.push(r.name);
    }
    const res = WB.findExtFiles(entries, { kind: this.kind, pn: target.pn, rev, text, limit: this.shown });
    status.setText(`${res.total} match${res.total === 1 ? "" : "es"} in ${entries.length.toLocaleString()} files${text ? "" : ` for part number ${target.pn}`}${rev ? `; revision ${rev} first` : ""}; showing ${res.hits.length}.${capped.length ? ` Stopped at 200,000 files in ${capped.join(", ")}: search a narrower folder.` : ""}${res.total > res.hits.length ? ` Showing ${res.hits.length}.` : ""}`);
    const fs = nodeFs(), tbl = list.createEl("table"); tbl.style.width = "100%";
    for (const hit of res.hits) {
      const root = roots.find((r: any) => r.name === hit.root), abs = extAbs(root.path, hit.file); let st: any = null; try { st = abs ? fs.statSync(abs) : null; } catch { /* gone */ }
      const tr = tbl.createEl("tr");
      tr.createEl("td", { text: `${hit.root}: ${hit.file}${hit.words === "close" ? " (close match)" : hit.pnLoose ? " (number later in the name)" : ""}` });
      tr.createEl("td", { text: hit.rev ? (rev && !WB.drawingRevisionMatches(rev,hit.rev) ? `${hit.rev} (differs)` : hit.rev) : "—" });
      tr.createEl("td", { text: st ? `${Math.round(st.size / 1024).toLocaleString()} KB · ${new Date(st.mtimeMs).toISOString().slice(0, 10)}` : "not readable" });
      const redline=this.kind==="drawing" && WB.isRedlineName(hit.file);
      const cell=tr.createEl("td"),open=cell.createEl("button",{text:"Open source"});
      open.disabled=!st;open.onclick=()=>void this.plugin.openExternal({root:hit.root,file:hit.file}).catch((e:any)=>new obsidian.Notice(String(e?.message??e)));
      const applicability:any[]=[];
      if(this.kind!=="drawing"&&pairs.length){const d=cell.createEl("details");d.createEl("summary",{text:"Manufacturer applicability (optional)"});for(const part of pairs){const label=d.createEl("label");const check=label.createEl("input",{type:"checkbox"});label.append(document.createTextNode(" "+[part.manufacturer||"(manufacturer unknown)",part.mpn].join(" / ")));d.createEl("br");applicability.push({part,check});}}
      const b = cell.createEl("button", { text: redline ? "Link redline to baseline" : "Add / review applicability" }); b.disabled = !st || (this.kind==="drawing" && !!target.rev && !WB.drawingRevisionMatches(target.rev,hit.rev)) || (redline && !target.rev);
      b.onclick = async () => {
        b.disabled = true; b.setText("Checking…");
        try {
          const ref: any = { kind: this.kind, root: hit.root, file: hit.file, rev: hit.rev, sha256: await sha256File(abs!), size: st.size, mtime: Math.round(st.mtimeMs), added: new Date().toISOString().slice(0, 19), by: this.plugin.author || "unknown" };
          const covered=applicability.filter(x=>x.check.checked).map(x=>x.part);
          if(covered.length){if(!window.confirm("I inspected this exact document and confirmed applicability to the selected manufacturer ordering codes:\n"+covered.map(p=>[p.manufacturer,p.mpn].join(" / ")).join("\n"))) {b.disabled=false;b.setText("Add / review applicability");return;}ref.manufacturerParts=covered;}
          if(covered.length){const now=await fs.promises.stat(abs!);if(now.size!==ref.size||Math.round(now.mtimeMs)!==ref.mtime||await sha256File(abs!)!==ref.sha256)throw Error("Document changed during applicability review; search again.");const f=this.plugin.app.vault.getAbstractFileByPath(this.notePath);if(!f||await this.plugin.app.vault.read(f)!==note)throw Error("Target changed during applicability review; reopen search.");}
          if (this.o.flowId) ref.flow = this.o.flowId;
          if (redline) { ref.drawingRole="redline"; ref.baseline=target.rev; }
          const plan = WB.planAddExtRef(this.plugin.files, this.notePath, ref);
          if (plan.problems.length) throw new Error(plan.problems[0]);
          if (!plan.writes.length) { new obsidian.Notice("MDSE: that file is already on the note."); this.result = ref; this.close(); return; }
          const r = await this.plugin.applyPlan(plan);
          this.result = ref; undoNotice(r.message, r.undo); this.close();
        } catch (e: any) { b.setText("Add"); b.disabled = false; new obsidian.Notice("MDSE: " + String(e?.message ?? e), 10000); }
      };
    }
    if (res.total > res.hits.length) { const more = list.createEl("button", { text: `Show more (${res.total - res.hits.length} left)` }); more.onclick = () => { this.shown += 100; this.draw(inp.value); }; }
    if (!res.hits.length) list.createDiv({ cls: "setting-item-description", text: "Nothing matched. Try fewer words, All folders, or Rescan folders if the file was added since." });
  }
}


/** Explicitly shared review records, distinct from private drafts and governed notes. */
class SharedReviewModal extends obsidian.Modal{
  plugin:any; path:string; uid:string; result:any=null; busy=false; shown=100;
  constructor(app:any,plugin:any,path="",uid=""){super(app);this.plugin=plugin;this.path=path;this.uid=uid;}
  onOpen(){void this.draw();}
  async draw(){
    const el=this.contentEl;el.empty();el.createEl("h3",{text:"Shared review observations"});
    el.createEl("p",{text:"Reads every available personal review database in this private vault. Observations are not approval decisions or changes to engineering definitions."});
    const status=el.createDiv({text:"Reading available databases…"});
    if(this.uid){
      el.createEl("p",{text:"Target: "+this.path+" · "+this.uid});
      const input=el.createEl("textarea",{placeholder:"Record a review observation"});input.style.width="100%";
      const publish=el.createEl("button",{text:"Publish to my database"});publish.onclick=async()=>{
        if(this.busy||!input.value.trim())return;
        if(!window.confirm("Publish this observation for other users of this private vault?"))return;
        this.busy=true;publish.disabled=true;
        try{await this.plugin.publishReviewObservation(this.path,this.uid,input.value.trim());await this.draw();}
        catch(e:any){status.setText("Publish failed: "+String(e?.message??e));}
        finally{this.busy=false;publish.disabled=false;}
      };
    }
    const search=el.createEl("input",{type:"text",placeholder:"Filter by target, owner or text"}), refresh=el.createEl("button",{text:"Refresh databases"}), list=el.createDiv();
    refresh.onclick=()=>{void this.draw();};
    try{
      this.result=await this.plugin.sharedDbQuery();
      status.setText(this.result.sources+" database(s); "+this.result.rows.length+" observations; "+this.result.issues.length+" unreadable or incompatible source(s). Snapshot of files available here, not proof of synchronization.");
      for(const issue of this.result.issues)el.createDiv({text:issue,cls:"setting-item-description"});
      const render=()=>{
        list.empty();const q=search.value.trim().toLowerCase(), matches=this.result.rows.filter((r:any)=>[r.targetUid,r.notePath,r.author,r.text].join(" ").toLowerCase().includes(q));
        list.createDiv({text:matches.length+" matching observations"});
        for(const r of matches.slice(0,this.shown)){const row=list.createDiv();row.createEl("strong",{text:r.author+" · "+r.at+" · "+r.notePath});row.createDiv({text:r.text});row.createDiv({cls:"setting-item-description",text:r.targetUid+" · "+r.source+(r.duplicateId?" · duplicate ID: review":"")+(r.duplicateObservation?" · repeated observation: review":"")});}
        if(matches.length>this.shown){const more=list.createEl("button",{text:"Show next 100"});more.onclick=()=>{this.shown+=100;render();};}
      };search.oninput=()=>{this.shown=100;render();};render();
    }catch(e:any){status.setText("Database query failed: "+String(e?.message??e));}
  }
}

/** A single preview/apply surface for vault, selected-part and ECO document linking. */
function mountDocumentLinkScan(el:any,plugin:any,mode:"vault"|"part"|"eco",current=""){
  let prepared:any[]=[],busy=false,closed=false;
    el.empty();
    el.createEl("h3", { text: mode === "vault" ? "Link documents across vault" : mode === "eco" ? "Link documents for ECO parts" : "Link documents for this part" });
    const status = el.createDiv({ cls: "setting-item-description", text: "Scan filenames and preview proposed links before any note is changed." });
    const controls = el.createDiv({ cls: "mdse-ext-row" }), refresh = controls.createEl("button", { text: "Rescan folders" }), apply = controls.createEl("button", { text: "Apply reviewed links" });
    apply.disabled = true;
    const results = el.createDiv();
    const prepare = async (force = false) => {
      if (busy||closed) return;
      busy = true; apply.disabled = true; refresh.disabled = true; results.empty();
      try {
        const out = await plugin.documentLinkCandidates(mode, current, force, (m: string) => status.setText(m));
        if(closed)return;prepared = out.additions;
        const total = prepared.reduce((n: number, x: any) => n + x.entries.length, 0);
        status.setText(out.files + " files indexed; " + prepared.length + " notes, " + total + " proposed links; " +
          out.skipped + " possible matches need manual review." + (out.warnings.length ? " " + out.warnings.join("; ") : ""));
        const list = results.createEl("div");
        for (const a of prepared.slice(0, 100)) {
          const row = list.createDiv();
          row.createEl("strong", { text: a.path + " (" + a.entries.length + ")" });
          row.createEl("div", { cls: "setting-item-description", text: a.entries.slice(0, 5).map((e: any) => e.root + ":" + e.file).join("; ") +
            (a.entries.length > 5 ? " …" : "") });
        }
        if (prepared.length > 100) results.createDiv({ cls: "setting-item-description", text: "Showing first 100 affected notes; all proposed notes are included in Apply." });
        apply.disabled = !total || !!out.warnings.length;
      } catch (e: any) { status.setText("Scan failed: " + String(e?.message ?? e)); }
      finally { busy = false; refresh.disabled = false; }
    };
    refresh.onclick = () => { void prepare(true); };
    apply.onclick = async () => {
      if (busy||closed) return;
      busy = true; apply.disabled = true;
      try {
        const refs: any[] = [];
        for (const a of prepared) {
          const selected: any[] = [];
          for (const entry of a.entries) {
            const abs = entry.root === "vault" ? extAbs(plugin.app.vault.adapter.basePath, entry.file) :
              extAbs(plugin.extRootOf({ root: entry.root })?.path ?? "", entry.file);
            if (!abs) throw new Error("Cannot resolve " + entry.root + ":" + entry.file);
            const stat = await require("fs").promises.stat(abs);
            selected.push({ kind: entry.kind, root: entry.root, file: entry.file, rev: entry.rev, sha256: await sha256File(abs),
              size: stat.size, mtime: Math.round(stat.mtimeMs), added: new Date().toISOString().slice(0, 19), by: plugin.author || "unknown" });
          }
          refs.push({ path: a.path, refs: selected });
        }
        const plan = WB.planAddExtRefs(plugin.files, refs);
        if (plan.problems.length) throw new Error(plan.problems[0]);
        if (!plan.writes.length) { status.setText("No changes: these documents are already linked."); return; }
        if(closed)return;const result = await plugin.applyPlan(plan);
        undoNotice(result.message, result.undo);
        if(!closed){status.setText(result.message);results.empty();prepared=[];apply.disabled=true;}
      } catch (e: any) { status.setText("Could not apply: " + String(e?.message ?? e)); apply.disabled = false; }
      finally { busy = false; }
    };
    void prepare();
  return {destroy(){closed=true;el.empty();}};
}
class DocumentLinkScanModal extends obsidian.Modal {
  plugin:any;mode:"vault"|"part"|"eco";current:string;mounted:{destroy():void}|null=null;
  constructor(app:any,plugin:any,mode:"vault"|"part"|"eco",current=""){super(app);this.plugin=plugin;this.mode=mode;this.current=current;}
  onOpen(){this.mounted=mountDocumentLinkScan(this.contentEl,this.plugin,this.mode,this.current);}
  onClose(){this.mounted?.destroy();this.mounted=null;}
}

/** Bounded read-only inventory and operation review; no cleanup actions. */
function mountTransactionEvidence(el:any,plugin:any,initialId=""){
  let closed=false;
    el.empty();el.createEl("h3",{text:"Engineering transaction recovery review"});
    el.createEl("p",{text:"Inspect retained intent and current target content. Eligibility is a read-only diagnostic, not recovery approval. Terminal execution is disabled. A managed review observation does not clear the transaction block. Close other writers before inspection; independent writers are not excluded."});
    const refresh=el.createEl("button",{text:"Inspect retained transactions"}),filter=el.createEl("input",{type:"search",placeholder:"Filter transaction ID"});
    if(initialId)filter.value=initialId;
    const lease=el.createEl("p",{text:"Workspace lease not yet inspected"}),leaseButton=el.createEl("button",{text:"Inspect workspace lease"});
    leaseButton.onclick=async()=>{try{const d=await plugin.inspectWorkspaceLease();if(!closed)lease.textContent=d.state+" · "+(d.record?d.record.actor+" · "+d.record.operation+" · "+d.record.at+" · ":"")+d.detail;}catch(e:any){if(!closed)lease.textContent=String(e?.message??e);}};
    const status=el.createEl("p"),body=el.createDiv();let busy=false,rows:any[]=[];
    const draw=()=>{
      body.empty();const selected=rows.filter(r=>r.id.includes(filter.value.trim())).sort((a,b)=>Number(b.state==="review")-Number(a.state==="review")||b.id.localeCompare(a.id));
      for(const row of selected.slice(0,200)){
        const d=body.createEl("details");d.createEl("summary",{text:row.state+" · "+row.id});d.createEl("p",{text:row.detail});
        const inspect=d.createEl("button",{text:"Compare current targets"}),detail=d.createDiv();
        inspect.onclick=async()=>{if(busy)return;busy=true;inspect.disabled=true;refresh.disabled=true;detail.empty();
          try{const r=await plugin.inspectTransactionEvidence(row.id);if(closed)return;
            detail.createEl("p",{text:"Actor: "+r.actor+" · prepared: "+r.at+" · checked: "+r.checkedAt});
            const eligibility=r.eligibility;
            if(eligibility){
              const headline=eligibility.state==="eligible"?(eligibility.disposition==="accept-before"?"Recovery eligibility: original state matches":"Recovery eligibility: intended state matches"):eligibility.state==="terminal"?"Recovery eligibility: historical terminal record":"Recovery eligibility: held";
              detail.createEl("h4",{text:headline});
              detail.createEl("p",{text:eligibility.detail});
              detail.createEl("p",{text:"Read-only inspection. Terminal recovery execution disabled; no authority or release approval implied. Other workspace holds are independent."});
            }
            detail.createEl("p",{text:["before","after","both","other","held"].map(s=>s+": "+r.targets.filter((t:any)=>t.state===s).length).join(" · ")});
            for(const t of r.targets.slice(0,250))detail.createEl("p",{text:t.state+" · "+t.path+" · "+t.detail});
            if(r.targets.length>250)detail.createEl("p",{text:"First 250 targets shown; retained intent remains available locally."});
            if(r.dispositionPresent){detail.createEl("p",{text:r.disposition?"Recorded observation: "+r.disposition.disposition+" · "+r.disposition.actor+" · "+r.disposition.at+" · "+r.disposition.reason:"Retained review evidence differs from current journal; preserve for investigation."});}
            else if(r.historical.state==="review"){
              const reason=detail.createEl("input",{type:"text",placeholder:"Reason for recovery disposition"});
              reason.maxLength=1000;
              const record=detail.createEl("button",{text:"Record observation (does not unblock)"});
              record.onclick=async()=>{if(busy)return;busy=true;record.disabled=true;refresh.disabled=true;
                try{const result=await plugin.recordTransactionReview(row.id,{preparedHash:r.preparedHash,receiptHash:r.receiptHash,targets:r.targets},reason.value);if(!closed)detail.createEl("p",{text:"Recorded "+result.disposition+"; transaction remains blocked."});}
                catch(e:any){if(!closed){detail.createEl("p",{text:String(e?.message??e)});record.disabled=false;}}
                finally{busy=false;if(!closed)refresh.disabled=false;}
              };
            }
          }catch(e:any){if(!closed)detail.createEl("p",{text:String(e?.message??e)});}finally{busy=false;if(!closed){inspect.disabled=false;refresh.disabled=false;}}
        };
      }
      if(selected.length>200)body.createEl("p",{text:"First 200 records shown; filter by ID."});
    };
    filter.oninput=draw;
    refresh.onclick=async()=>{if(busy)return;busy=true;refresh.disabled=true;status.textContent="Inspecting…";body.empty();
      try{rows=await plugin.inspectTransactionEvidence();if(closed)return;status.textContent=rows.length+" records · "+rows.filter(r=>r.state==="review").length+" unresolved";draw();}
      catch(e:any){if(!closed)status.textContent=String(e?.message??e);}finally{busy=false;if(!closed)refresh.disabled=false;}
    };
    refresh.click();
  return {destroy(){closed=true;el.empty();}};
}
class TransactionEvidenceModal extends obsidian.Modal {
  plugin:any;mounted:{destroy():void}|null=null;
  constructor(app:any,plugin:any){super(app);this.plugin=plugin;}
  onOpen(){this.mounted=mountTransactionEvidence(this.contentEl,this.plugin);}
  onClose(){this.mounted?.destroy();this.mounted=null;}
}
class DocumentInventoryReviewModal extends obsidian.Modal {
  plugin:any;closed=false;
  constructor(app:any,plugin:any){super(app);this.plugin=plugin;}
  onClose(){this.closed=true;this.contentEl.empty();}
  onOpen(){
    const el=this.contentEl;el.empty();el.createEl("h3",{text:"Document inventory and recovery review"});
    el.createEl("p",{text:"Scan vault and configured external roots for identical bytes. Never delete or relocate copies. Narrow large libraries by filename or root (max 10,000 files per scan)."});
    const root=el.createEl("select");root.createEl("option",{value:"",text:"All configured roots"});root.createEl("option",{value:"vault",text:"Vault"});for(const r of this.plugin.settings.extRoots)if(r.path&&WB.portableDocumentRootAllowed(r.name))root.createEl("option",{value:r.name,text:r.name});
    const filter=el.createEl("input",{type:"search",placeholder:"Filter path / filename"});
    const scan=el.createEl("button",{text:"Fingerprint inventory"}),history=el.createEl("button",{text:"Inspect managed document operations"});
    const status=el.createEl("p"),body=el.createDiv();let busy=false;
    const run=async(fn:()=>Promise<void>)=>{if(busy)return;busy=true;scan.disabled=history.disabled=true;body.empty();try{await fn();}catch(e:any){if(!this.closed)status.textContent=e?.message??String(e);}finally{busy=false;if(!this.closed)scan.disabled=history.disabled=false;}};
    scan.onclick=()=>void run(async()=>{
      const result=await this.plugin.fingerprintDocuments(root.value,filter.value,(s:string)=>{if(!this.closed)status.textContent=s;});
      if(this.closed)return;const held=result.rows.filter((r:any)=>r.state==="held");
      status.textContent=result.rows.length+" inspected · "+result.groups.length+" duplicate groups · "+held.length+" held. "+result.warnings.join("; ");
      for(const group of result.groups.slice(0,200)){
        const d=body.createEl("details");d.createEl("summary",{text:group.length+" copies · "+group[0].sha256+" · "+group[0].size+" bytes"});
        for(const r of group)d.createEl("p",{text:r.root+":"+r.file});
      }
      for(const r of held.slice(0,100))body.createEl("p",{text:"Held: "+r.root+":"+r.file+" · "+r.reason});
      if(result.groups.length>200||held.length>100)body.createEl("p",{text:"Display capped; narrow the filter to inspect remaining results."});
      const save=body.createEl("button",{text:"Export inventory JSON"});save.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="MDSE-document-inventory.json";a.click();URL.revokeObjectURL(url);};
    });
    history.onclick=()=>void run(async()=>{
      const rows=await this.plugin.reviewManagedDocuments();if(this.closed)return;status.textContent=rows.length+" retained operations; historical outcome is separate from current evidence.";
      for(const r of rows){const d=body.createEl("details");d.createEl("summary",{text:r.state+" · "+r.id});d.createEl("p",{text:r.file+" · "+r.fileState});d.createEl("p",{text:r.notePath+" · "+r.noteState});d.createEl("p",{text:r.detail});}
    });
  }
}
/** Explicit managed copy, distinct from linking a PDM-owned external file. */
class ManagedDocumentModal extends obsidian.Modal {
  plugin:any;notePath:string;closed=false;
  constructor(app:any,plugin:any,notePath:string){super(app);this.plugin=plugin;this.notePath=notePath;}
  onClose(){this.closed=true;this.contentEl.empty();}
  onOpen(){
    const el=this.contentEl;el.empty();el.createEl("h3",{text:"Import managed document"});
    el.createEl("p",{text:"Creates an immutable content-addressed copy (or reuses an identical file) and adds the existing document reference to "+this.notePath+". PDM-owned originals stay external."});
    const input=el.createEl("input",{type:"file"});input.accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.docx,.xlsx,.txt,.csv";
    const kind=el.createEl("select");for(const k of ["document","drawing","datasheet"])kind.createEl("option",{value:k,text:k});
    const prepare=el.createEl("button",{text:"Review copy and association"}),apply=el.createEl("button",{text:"Confirm import"});apply.disabled=true;
    const status=el.createEl("p"),detail=el.createEl("pre");detail.style.whiteSpace="pre-wrap";let proposal:any=null,source:any=null,serial=0,busy=false;
    const clear=()=>{++serial;proposal=source=null;apply.disabled=true;detail.textContent="";};input.onchange=kind.onchange=clear;
    prepare.onclick=async()=>{
      if(busy)return;clear();const req=serial,file=input.files?.[0];if(!file){status.textContent="Choose a file.";return;}
      busy=true;prepare.disabled=true;
      try{if(file.size>WB.MANAGED_DOCUMENT_LIMIT)throw Error("File exceeds 25 MiB");const selected={name:file.name,bytes:new Uint8Array(await file.arrayBuffer()),kind:kind.value};const plan=await this.plugin.previewManagedDocument(this.notePath,selected);
        if(this.closed||req!==serial)return;proposal=plan;source=selected;detail.textContent=plan.action+" · "+plan.ref.file+"\nSHA-256: "+plan.sha256+"\nRevision: "+(plan.ref.rev||"not specified")+"\n"+(plan.before===plan.after?"Association already exists":"Add document association");status.textContent="Review the document identity and target. No files written.";apply.disabled=false;
      }catch(e:any){if(!this.closed)status.textContent=e?.message??String(e);}finally{busy=false;if(!this.closed)prepare.disabled=false;}
    };
    apply.onclick=async()=>{if(busy||!proposal||!source)return;busy=true;input.disabled=kind.disabled=prepare.disabled=apply.disabled=true;try{const r=await this.plugin.confirmManagedDocument(proposal,source);if(!this.closed){status.textContent="Verified "+r.action+": "+r.file;detail.textContent="Operation "+r.id;}}catch(e:any){if(!this.closed)status.textContent=e?.message??String(e);}finally{busy=false;if(!this.closed){input.disabled=kind.disabled=prepare.disabled=false;proposal=source=null;}}};
  }
}

/** Host callbacks shared by the panel (right) and the table view (main). */
function hostFor(plugin: any): any {
  return {
    openNote: (p: string) => {                                          // D-0158: every note opens in a new tab, so the view it came from stays one tab back
      const app = plugin.app, file = app.vault.getAbstractFileByPath(p) ?? app.metadataCache.getFirstLinkpathDest(p, "");
      if (file) void openArtifact(app, file); else void app.workspace.openLinkText(p, "", "tab");
    },
    openTable: (lens: string) => plugin.openTable(lens),
    openWorkspaceSection:(section:string,id?:string)=>void plugin.openWorkspaceManagement(section,id).catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e))),
    currentSelection: () => plugin.selected || null,
    openWorkflow: (area: string, lens: string, selected: string) => plugin.showWorkflowInPanel(area, lens, selected),
    quickCreate: (templateId: string, selectedPath: string) => plugin.openQuickCreate(templateId, selectedPath),
    openNumbering: () => new NumberingModal(plugin).open(),
    openCanvas: (lens: string, spec: unknown, selectedPath: string) => plugin.openCanvas(lens, spec, selectedPath),
    sharedReviewQuery: () => plugin.sharedDbQuery(),
    publishReview: (path:string,uid:string,text:string) => plugin.publishReviewObservation(path,uid,text),
    openMemberCanvas: (owner: string, key: string) => plugin.openMemberCanvas(owner, key),
    addToCanvas: (anchor: string, paths: string[], expectedCanvasPath?: string) => plugin.addToCanvasPreview(anchor, paths, true, false, null, expectedCanvasPath),
    activeCanvasPath: () => plugin.canvasTarget()?.path ?? null,
    canvasIncluded: () => plugin.canvasIncluded(),
    updateIncluded: (anchor: string, scope: string[], checked: string[], directChildren: string[]) => plugin.updateCanvasIncluded(anchor, scope, checked, directChildren),
    discoverRelated: (sources: string[], mode: { workflow: "document" | "define" | "structure" | "verify"; all: boolean }) => plugin.discoverRelatedOnCanvas(sources, mode),
    discoveryActive: () => plugin.isDiscoveryActive(),
    stopDiscovery: () => plugin.stopDiscoveryOnCanvas(),
    keepSelectedDiscovery: () => plugin.changeSelectedDiscovery("keep"),
    dismissSelectedDiscovery: () => plugin.changeSelectedDiscovery("dismiss"),
    openPickCanvas: (paths: string[], label: string, relations: boolean, group: boolean, replace: boolean) => plugin.openPickCanvas(paths, label, relations, group, replace),
    openStructureCanvas: (path: string, mode: "direct" | "full") => plugin.openStructureCanvas(path, mode),
    autoLayout: () => plugin.autoLayoutCanvas(),
    cardAction: (kind: string) => plugin.cardActionOnSelected(kind),
    refreshCanvas: () => plugin.refreshCanvasView(),
    addChildren: (parent: string, paths: string[]) => plugin.addToCanvasPreview(parent, paths, true, false, parent),
    newCanvasFrom: (anchor: string, paths: string[]) => plugin.addToCanvasPreview(anchor, paths, true, true),
    saveCanvas: () => plugin.saveWithPicker(),
    hasPreview: () => !!plugin.preview,
    updateNote: (path: string, change: any) => plugin.updateNote(path, change),
    categoryRules: () => plugin.files.get(WB.CATEGORY_RULES_PATH) ?? null,
    applyCategoryWord: (word: string, category: string, paths: string[]) => plugin.applyCategoryWord(word, category, paths),
    editRelationship: (ref: unknown) => plugin.editRelationship(ref),
    edit: {
      files: () => plugin.files,
      classes: () => CLASSES,
      author: () => plugin.author,
      folders: () => [...new Set<string>([...(plugin.ix?.notes?.values?.() ?? [])].map((n: any) => n.folder as string))].sort(),
      applyPlan: (plan: any) => plugin.applyPlan(plan),
      reviewedRequirementDraft: true,
      get store() { return plugin.flowStore(); },
      openGuide: (def: any, heading?: string) => plugin.openFlowGuide(def, heading),
      attachExternal: (notePath: string, kind: string, o: any) => plugin.attachExternal(notePath, kind, o),
      createRedlineCopy: (rec:any,ref:any,expectedNote:string)=>plugin.confirmRedlineCopy(rec,ref,expectedNote),
      openRedlineCopy: (rec:any)=>plugin.openRedlineCopy(rec),
      exportRedline: (rec:any)=>plugin.exportRedline(rec),
      reconcileRedlineExport: (rec:any)=>plugin.exportRedline(rec,true),
      openExternal: (ref: any) => plugin.openExternal(ref),
    },
  };
}

function mountWorkspaceDocuments(el:any,plugin:any,initialId=""){
  let closed=false,busy=false;el.empty();el.createEl("h3",{text:"Managed document history"});
  el.createEl("p",{text:"Inspect file content and note associations. Historical completion is distinct from current state. No automatic replay or terminal recovery."});
  const refresh=el.createEl("button",{text:"Inspect document operations"}),filter=el.createEl("input",{type:"search",placeholder:"Filter document or operation ID"}),status=el.createEl("p"),body=el.createDiv();filter.value=initialId||"";
  let rows:any[]=[],limit=50;
  const draw=()=>{if(closed)return;body.empty();const q=filter.value.trim().toLowerCase(),matching=rows.filter(r=>[r.id,r.file,r.notePath,r.detail].join(" ").toLowerCase().includes(q));
    status.textContent=matching.length+" matching operations · "+rows.filter(r=>r.state==="review").length+" requiring review";
    for(const r of matching.slice(0,limit)){
      const group=body.createEl("details");group.createEl("summary",{text:r.state+" · "+r.id});
      group.createEl("p",{text:r.file+" · file "+r.fileState});group.createEl("p",{text:r.notePath+" · association "+r.noteState});group.createEl("p",{text:r.detail});
      const f=plugin.app.vault.getAbstractFileByPath(r.notePath);if(f?.extension==="md"){const open=group.createEl("button",{text:"Open associated note"});open.onclick=()=>void openArtifact(plugin.app,f);}
    }
    if(matching.length>limit){const more=body.createEl("button",{text:"Show more"});more.onclick=()=>{limit+=50;draw();};}
  };
  filter.oninput=()=>{limit=50;draw();};
  refresh.onclick=async()=>{if(closed||busy)return;busy=true;refresh.disabled=true;body.empty();status.textContent="Inspecting document history…";
    try{rows=await plugin.reviewManagedDocuments();draw();}catch(e){if(!closed)status.textContent=e instanceof Error?e.message:String(e);}finally{busy=false;if(!closed)refresh.disabled=false;}};
  refresh.click();return {destroy(){closed=true;el.empty();}};
}
function mountWorkspaceDrafts(el:any,plugin:any,resume:(guid:string)=>void){
  let closed=false,busy=false,serial=0;el.empty();el.createEl("h3",{text:"My local drafts"});el.createEl("p",{text:"Private unfinished flows, including edits to previously submitted records. No engineering publication until a section is submitted."});
  const buttons=el.createDiv(),refresh=buttons.createEl("button",{text:"Refresh drafts"}),save=buttons.createEl("button",{text:"Save local drafts now"}),filter=el.createEl("input",{type:"search",placeholder:"Filter flow, author or state"}),status=el.createEl("p"),list=el.createDiv();
  let rows:any[]=[],limit=50;
  const draw=()=>{if(closed)return;list.empty();const q=filter.value.trim().toLowerCase(),matching=rows.filter(r=>[r.label,r.guid,r.author,r.state,r.detail].join(" ").toLowerCase().includes(q));
    for(const r of matching.slice(0,limit)){
      const box=list.createEl("details");box.createEl("summary",{text:(r.state==="new"?"Not submitted":r.state==="resume"?"Local changes":"Needs review")+" · "+r.label});box.createEl("p",{text:r.savedAt+" · "+r.author+" · "+r.detail});
      const inspect=box.createEl("button",{text:"Inspect local draft content"});inspect.onclick=()=>{const out=box.createEl("textarea");out.readOnly=true;out.rows=12;out.style.width="100%";out.value=r.raw;inspect.disabled=true;};
      if(r.state!=="review"){const go=box.createEl("button",{text:"Resume draft"});go.onclick=()=>{try{resume(r.guid);}catch(e){status.textContent=e instanceof Error?e.message:String(e);}};}
    }
    if(matching.length>limit){const more=list.createEl("button",{text:"Show more drafts"});more.onclick=()=>{limit+=50;draw();};}
    if(!matching.length)list.createEl("p",{text:"No matching drafts."});
  };
  const load=()=>{try{if(!plugin.flowDb)throw Error("Local database unavailable; retained checkpoint inspection remains available.");rows=WB.allFlowDrafts(plugin.flowDb,plugin.files,plugin.author);status.textContent=rows.length+" drafts · "+rows.filter(r=>r.state==="review").length+" require review · "+(plugin.localDbSaveError?"Save held: "+plugin.localDbSaveError:plugin.flowDb.dirty?"Unsaved database changes":"No pending database save");draw();}catch(e){status.textContent=e instanceof Error?e.message:String(e);list.empty();}};
  refresh.onclick=load;filter.oninput=()=>{limit=50;draw();};save.onclick=async()=>{if(busy||closed)return;busy=true;save.disabled=true;try{if(!plugin.flowDb)throw Error("Local database unavailable");await plugin.saveFlowDb();}catch(e){if(!closed)status.textContent=e instanceof Error?e.message:String(e);}finally{busy=false;if(!closed){save.disabled=false;load();}}};
  const recovery=el.createEl("details");recovery.createEl("summary",{text:"Recover a draft from a retained checkpoint"});const area=recovery.createDiv();
  void(async()=>{try{
    const a=plugin.personalAdapter(),SQL=await initSqlJs({wasmBinary:WB.base64Bytes(SQLJS_WASM_B64)});if(closed)return;
    const host={list:async(root:string)=>(await a.exists(root))?a.list(root):{files:[],folders:[]},read:async(path:string)=>(await a.exists(path))?new Uint8Array(await a.readBinary(path)):null};
    const inventory=await WB.listLocalDbCheckpoints(host,WB.WB_DB_PATH);if(closed)return;
    area.createEl("p",{text:inventory.candidates.length+" checkpoints · "+inventory.held.length+" unexpected entries held. Checkpoint names identify content, not time."});
    if(inventory.held.length)area.createEl("p",{text:inventory.held.slice(0,50).join("; ")});
    if(!inventory.candidates.length)return;
    const select=area.createEl("select");for(const rel of inventory.candidates)select.createEl("option",{value:rel,text:rel.split("/").at(-1)});
    const inspect=area.createEl("button",{text:"Inspect checkpoint"}),result=area.createDiv();
    select.onchange=()=>{++serial;result.empty();};
    const read=async(rel:string)=>WB.inspectLocalDbCheckpoint(host,WB.WB_DB_PATH,rel,(bytes:Uint8Array)=>WB.openWorkbenchDb(SQL,bytes));
    inspect.onclick=async()=>{if(busy||closed)return;const request=++serial,rel=select.value;busy=true;inspect.disabled=true;result.empty();
      try{const report=await read(rel);if(closed||request!==serial)return;
        const retained=report.result.tables.find((t:any)=>t.name==="drafts")?.rows??[];
        result.createEl("p",{text:retained.length+" verified retained drafts. Selectively copy an eligible missing draft; existing drafts are never replaced."});
        for(const row of retained){
          const r=WB.inspectFlowDraft(row,plugin.files,plugin.author),box=result.createEl("details");box.createEl("summary",{text:r.state+" · "+r.label});box.createEl("p",{text:r.savedAt+" · "+r.detail});
          const preview=box.createEl("textarea");preview.readOnly=true;preview.rows=8;preview.style.width="100%";preview.value=r.raw;
          const existing=plugin.flowDb?.one("SELECT guid FROM drafts WHERE guid = ?",[r.guid]);
          if(existing)box.createEl("p",{text:"A current local draft already exists. Compare manually; neither version is replaced."});
          if(r.state!=="review"&&!existing&&plugin.flowDb&&plugin.localDbCheckpoint){
            const restore=box.createEl("button",{text:"Restore this missing local draft"});
            restore.onclick=async()=>{if(closed||busy||request!==serial)return;busy=true;restore.disabled=true;
              try{const next=await read(rel);if(closed||request!==serial)return;
                const found=next.result.tables.find((t:any)=>t.name==="drafts")?.rows.filter((x:any)=>x.guid===row.guid)??[];
                if(found.length!==1||JSON.stringify(found[0])!==JSON.stringify(row))throw Error("Checkpoint draft changed; inspect again");
                if(WB.currentFlow()?.rec.guid===r.guid)throw Error("Close the currently open flow before restoring its draft");
                if(!plugin.flowDb||!plugin.localDbCheckpoint)throw Error("Local draft database unavailable");
                WB.restoreFlowDraft(plugin.flowDb,found[0],plugin.files,plugin.author);
                await plugin.saveFlowDb();if(!closed)box.createEl("p",{text:"Draft restored and save verified. Resume from My local drafts."});
              }catch(e){if(!closed)box.createEl("p",{text:"Restore or save held: "+(e instanceof Error?e.message:String(e))+". Inspect the current local draft list before retrying."});}
              finally{busy=false;if(!closed)load();}
            };
          }
        }
        const exportBox=result.createEl("details");exportBox.createEl("summary",{text:"Full verified checkpoint JSON"});const output=exportBox.createEl("textarea");output.readOnly=true;output.rows=12;output.style.width="100%";output.value=report.json;
      }catch(e){if(!closed&&request===serial)result.createEl("p",{text:e instanceof Error?e.message:String(e)});}finally{busy=false;if(!closed)inspect.disabled=false;}};
  }catch(e){if(!closed)area.createEl("p",{text:"Checkpoint inspection held: "+(e instanceof Error?e.message:String(e))});}})();
  load();return {destroy(){closed=true;++serial;el.empty();}};
}
class PanelView extends obsidian.ItemView {
  plugin:any;app_:any=null;syncLabel:HTMLElement|null=null;syncListener:(()=>void)|null=null;
  private switchWorkspace:((section:string,id?:string)=>void)|null=null;
  private workspaceMounted:{destroy():void;canLeave?():boolean}|null=null;
  currentSection="home";
  constructor(leaf:any,plugin:any){super(leaf);this.plugin=plugin;}
  getViewType(){return PANEL;}
  getDisplayText(){return "MDSE Workbench";}
  getIcon(){return "network";}
  showWorkspace(section="overview",id?:string){this.switchWorkspace?.(section,id);}
  async onOpen(){
    this.contentEl.empty();this.contentEl.style.padding="0";this.contentEl.style.height="100%";
    this.contentEl.style.display="flex";this.contentEl.style.flexDirection="column";
    const bar=this.contentEl.createDiv();bar.style.padding="4px 8px";bar.style.display="flex";bar.style.gap="6px";bar.style.alignItems="center";bar.style.flexWrap="wrap";
    const label:HTMLElement=bar.createEl("span");this.syncLabel=label;label.style.flex="1";label.style.fontSize="var(--font-ui-smaller)";
    const update=()=>{const status=this.plugin.syncStatus;if(this.syncLabel){this.syncLabel.textContent="Git: "+status.phase;this.syncLabel.title=status.detail+(status.checkedAt?" · "+status.checkedAt:"");}};
    this.syncListener=update;this.plugin.syncListeners.add(update);update();
    const work=bar.createEl("button",{text:"My work"}),workType=bar.createEl("select"),flowSelect=bar.createEl("select"),workspace=bar.createEl("button",{text:"Workspace"});
    label.style.flex="0 0 auto";bar.prepend(work,workType,flowSelect,workspace);
    workType.setAttribute("aria-label","Work type");workType.createEl("option",{value:"",text:"Work type…"});
    for(const [id,name] of [["document","Document"],["define","Define"],["structure","Structure"],["verify","Verify"]])workType.createEl("option",{value:id,text:name});
    flowSelect.setAttribute("aria-label","Choose a flow");flowSelect.createEl("option",{value:"",text:"Flow…"});
    flowSelect.createEl("option",{value:"BOM",text:"Import BOM"});
    for(const group of ["Change","Define","Verify"]){const g=flowSelect.createEl("optgroup");g.label=group;for(const def of WB.flowDefs().filter((d:any)=>d.group===group))g.createEl("option",{value:def.id,text:def.name});}
    workspace.setAttribute("aria-expanded","false");
    const body=this.contentEl.createDiv();body.style.flex="1";body.style.minHeight="0";body.style.overflow="hidden";
    const context=await this.plugin.loadPanelContext();
    this.app_=WB.mountPanel(body,{...hostFor(this.plugin),rememberContext:(value:any)=>this.plugin.rememberPanelContext(context.key,value)},{mode:"panel",savedContext:context.value});
    const review=this.contentEl.createDiv();review.style.flex="1";review.style.minHeight="0";review.style.overflow="auto";review.style.padding="8px";review.style.display="none";
    let appliedCollection:any[]|undefined;
    this.switchWorkspace=(section:string,id?:string)=>{
      if(this.workspaceMounted?.canLeave&&!this.workspaceMounted.canLeave())return;
      this.workspaceMounted?.destroy();this.workspaceMounted=null;review.empty();
      const engineering=section==="engineering";this.currentSection=section;this.app_.suspendFollow(!engineering);
      body.style.display=engineering?"":"none";review.style.display=engineering?"none":"";
      workspace.setAttribute("aria-expanded",String(section==="overview"));work.setAttribute("aria-pressed",String(section==="home"));
      if(engineering){this.app_.select(this.plugin.selected||"");return;}
      if(!["overview","home","choose-flow","request"].includes(section)){
        const nav=review.createDiv(),button=nav.createEl("button",{text:"← Workspace overview"});
        button.onclick=()=>this.showWorkspace();
        if(section.startsWith("document-scan-")){const imports=nav.createEl("button",{text:"Back to imports"});imports.onclick=()=>this.showWorkspace("imports");}
      }
      const area=review.createDiv();
      const showError=(error:string)=>{if(error)new obsidian.Notice(error,8000);else this.showWorkspace("engineering");};
      const selected=()=>this.app_.isPinned()?this.app_.selected():this.plugin.ix?.notes.has(this.plugin.selected)?this.plugin.selected:this.app_.selected();
      if(section==="home")this.workspaceMounted=WB.mountPersonalWork(area,{
        inspect:async()=>{await this.plugin.ensureIndex();return {files:this.plugin.files,ix:this.plugin.ix,actor:this.plugin.author,drafts:this.plugin.flowDb?WB.allFlowDrafts(this.plugin.flowDb,this.plugin.files,this.plugin.author).map((d:any)=>{try{return {...d,requestPath:JSON.parse(d.raw).requestRef?.path};}catch{return d;}}):[],selected:selected()||""};},
        openFlow:(path:string)=>showError(this.app_.openSavedFlow(path)),resume:(guid:string)=>showError(this.app_.resumeDraft(guid)),
        openRequest:(path:string,flow:string,target:string)=>flow==="BOM"?this.showWorkspace("bom-request",path):showError(this.app_.startFlow(flow,target,path)),
        openNote:(path:string)=>{const f=this.plugin.app.vault.getAbstractFileByPath(path);if(f?.extension==="md")void openArtifact(this.plugin.app,f);},
        openQueue:()=>this.showWorkspace("work"),openDrafts:()=>this.showWorkspace("drafts")
      });
      else if(section==="choose-flow"){
        const def=WB.requestDefinition(id);if(!def)return;
        area.createEl("h3",{text:def.name});area.createEl("p",{text:"Start the work yourself or request it from engineering."});
        const n=this.plugin.ix?.notes.get(selected());if(n){area.createEl("p",{text:"Current item: "+n.title});const open=area.createEl("button",{text:"Open note in tab"});open.onclick=()=>{const f=this.plugin.app.vault.getAbstractFileByPath(n.path);if(f?.extension==="md")void openArtifact(this.plugin.app,f);};}
        const direct=area.createEl("button",{text:"Start work"});direct.onclick=()=>def.id==="BOM"?this.showWorkspace("imports","bom"):showError(this.app_.startFlow(def.id,selected()||""));
        const request=area.createEl("button",{text:"Request work"});request.onclick=()=>this.showWorkspace("request",id);
        const cancel=area.createEl("button",{text:"Back to My work"});cancel.onclick=()=>this.showWorkspace("home");
      }else if(section==="request"){
        const def=WB.requestDefinition(id);if(!def)return;
        this.workspaceMounted=WB.mountRequestEntry(area,def,{files:()=>this.plugin.files,actor:()=>this.plugin.author,apply:(plan:any)=>this.plugin.applyPlan(plan),saved:()=>this.showWorkspace("home"),index:()=>this.plugin.ix,selected:selected()||"",openNote:(path:string)=>{const f=this.plugin.app.vault.getAbstractFileByPath(path);if(f?.extension==="md")void openArtifact(this.plugin.app,f);}});
      }
      else if(section==="collection"){
        this.workspaceMounted=WB.mountEngineeringCollection(area,{
          snapshot:()=>this.plugin.collectionSnapshot(),inventory:(force:boolean,progress:(msg:string)=>void)=>this.plugin.collectionInventory(force,progress),
          prepareLinks:(selected:any[])=>this.plugin.previewCollectionLinks(selected),applyLinks:(plan:any)=>this.plugin.applyCollectionLinks(plan),openSource:(c:any)=>this.plugin.openCollectionSource(c),
          capture:(requestText:string,mapText:string,mapSha:string,expected?:string)=>this.plugin.captureCollectionEvidence(requestText,mapText,mapSha,expected),
          review:(input:any,sources:File[])=>this.plugin.reviewCollectionRefresh(input,sources),prepare:(input:any,sources:File[],rows:number[],expected:string)=>this.plugin.prepareCollectionRefresh(input,sources,rows,expected),
          applyRefresh:(text:string,sources:File[],fingerprint:string)=>this.plugin.applyPartRefresh(text,sources,fingerprint),
          element:(ix:any,path:string)=>WB.flowElementTools(ix,path,(p:string)=>{const f=this.plugin.app.vault.getAbstractFileByPath(p);if(f?.extension==="md")void openArtifact(this.plugin.app,f);})
        },{path:selected()||"",imported:appliedCollection,initialImport:id==="import"});
      }
      else if(section==="overview")this.workspaceMounted=WB.mountWorkspacePanel(area,{inspect:()=>this.plugin.workspaceOverview(),open:(next:string,target?:string)=>this.showWorkspace(next,target)});
      else if(section==="users"){
        area.createEl("h3",{text:"MDSE users"});
        area.createEl("p",{text:"Current author: "+(this.plugin.author||"not selected")+". Registration and personal selection use Bootstrap. Restart Obsidian after selection."});
        const button=area.createEl("button",{text:"Manage SharePoint users"});
        button.onclick=()=>{const bootstrap=this.plugin.app.plugins?.plugins?.["mdse-bootstrap"];if(typeof bootstrap?.openPersonalUsers!=="function"){new obsidian.Notice("Enable matching MDSE Bootstrap first.");return;}bootstrap.openPersonalUsers();};
      }
      else if(section==="work")this.workspaceMounted=WB.mountEngineeringWorkQueue(area,{openIntake:()=>this.showWorkspace("imports","intake"),inspect:async()=>{await this.plugin.ensureIndex();return WB.engineeringWorkQueue(this.plugin.files,this.plugin.ix,this.plugin.author,this.app_.selected()||this.plugin.selected||"");},openFlow:(path:string)=>{const error=this.app_.openSavedFlow(path);if(error){new obsidian.Notice(error,8000);return;}this.showWorkspace("engineering");},openNote:(path:string)=>{const file=this.plugin.app.vault.getAbstractFileByPath(path);if(file?.extension==="md")void openArtifact(this.plugin.app,file);else new obsidian.Notice("Record unavailable; refresh work queue");},openCollaboration:()=>this.showWorkspace("collaboration"),openDrafts:()=>this.showWorkspace("drafts"),openHandoff:(path:string)=>this.showWorkspace("handoff",path)},id==="related"?"related":"mine");
      else if(section==="handoff")this.workspaceMounted=WB.mountEngineeringHandoff(area,{preview:(request:any,observe:boolean)=>this.plugin.previewEngineeringHandoff(request,observe),openGit:()=>this.showWorkspace("collaboration"),openWork:()=>this.showWorkspace("work")},id);
      else if(section==="transactions")this.workspaceMounted=mountTransactionEvidence(area,this.plugin,id);
      else if(section==="changes"){
        const key="mdse.changeResolution."+this.plugin.app.vault.getName();
        this.workspaceMounted=WB.mountChangeResolution(area,{
          load:()=>this.plugin.loadChangeItems(),
          openNote:(path:string)=>{const file=this.plugin.app.vault.getAbstractFileByPath(path);if(file?.extension==="md")void openArtifact(this.plugin.app,file);},
          resolve:(item:any,choice:string,value:string|null,comment:string)=>this.plugin.resolveChangeItem(item,choice,value,comment),
          loadState:()=>{try{return JSON.parse(globalThis.localStorage?.getItem(key)??"{}");}catch{return {};}},
          saveState:(v:any)=>{try{globalThis.localStorage?.setItem(key,JSON.stringify(v));}catch{/* state is a convenience */}}
        });
      }
      else if(section==="document-scan-vault"||section==="document-scan-part"||section==="document-scan-eco")this.workspaceMounted=mountDocumentLinkScan(area,this.plugin,section.slice("document-scan-".length) as "vault"|"part"|"eco",id??"");
      else if(section==="documents")this.workspaceMounted=mountWorkspaceDocuments(area,this.plugin,id);
      else if(section==="drafts")this.workspaceMounted=mountWorkspaceDrafts(area,this.plugin,(guid:string)=>{const error=this.app_.resumeDraft(guid);if(error)throw Error(error);this.showWorkspace("engineering");});
      else if(section==="imports"||section==="bom-request"){
        let request:any;
        if(section==="bom-request"){const raw=this.plugin.files.get(id??""),rec=raw&&WB.parseWorkRequest(raw);if(!rec||rec.flow!=="BOM"){area.createEl("p",{text:"Original BOM request unavailable; refresh My work."});return;}request={ref:WB.requestReference(id,raw),description:rec.description,source:rec.values["bom.source"]??"",worksheet:rec.values["bom.sheet"]??""};}
        this.workspaceMounted=WB.mountImportReview(area,{request,openCollection:(pack?:any)=>{if(pack)appliedCollection=WB.collectionSeedOfPackage(pack);this.showWorkspace("collection",pack?"import":undefined);},classificationContext:(pack:any)=>this.plugin.bomIntakeContext(pack),elementContext:(path:string)=>WB.flowElementTools(this.plugin.ix,path,(p:string)=>{const f=this.plugin.app.vault.getAbstractFileByPath(p);if(f?.extension==="md")void openArtifact(this.plugin.app,f);}),intakeVaultUid:async()=>WB.workspaceVaultUid(await this.plugin.app.vault.adapter.read(".vault.yaml")),refreshPreview:(text:string,sources:File[])=>this.plugin.previewPartRefresh(text,sources),refreshApply:(text:string,sources:File[],fingerprint:string)=>this.plugin.applyPartRefresh(text,sources,fingerprint),preview:(pack:any)=>this.plugin.previewImportPackage(pack),previewDetailed:(pack:any)=>this.plugin.previewImportPackageDetailed(pack),openDocuments:(mode:string)=>{
          const selected=this.app_.selected()||this.plugin.selected||"";
          if(mode==="history"){this.showWorkspace("documents");return;}
          if(mode==="inventory"){new DocumentInventoryReviewModal(this.plugin.app,this.plugin).open();return;}
          if(mode==="vault"){this.showWorkspace("document-scan-vault");return;}
          if(!selected){new obsidian.Notice("Select a model note in Engineering first.");return;}
          if(mode==="managed"){new obsidian.Notice("MDSE: managed copies are retired (D-0210). Link the file where it is kept: Find and add a drawing, datasheet or document.",10000);return;}
          if(mode==="part"||mode==="eco")this.showWorkspace("document-scan-"+mode,selected);
        },apply:(pack:any)=>this.plugin.decideImportPackage(pack,true),deny:(pack:any)=>this.plugin.decideImportPackage(pack,false),history:()=>this.plugin.importHistory(),inspect:(fingerprint:string)=>this.plugin.inspectImport(fingerprint),recover:(fingerprint:string,reason:string)=>this.plugin.recoverImport(fingerprint,reason)},section==="bom-request"?"bom":id);
      }else if(section==="collaboration"){
        this.workspaceMounted=WB.mountCollaborationPanel(area,{review:(remote:boolean)=>this.plugin.reviewCollaboration(remote),compare:(path:string,kind:"index"|"history",heads?:{local:string;comparison:string})=>this.plugin.compareCollaboration(path,kind,heads),previewRecovery:(id:string)=>this.plugin.previewRecovery(id),recordRecovery:(plan:any)=>this.plugin.recordRecovery(plan),previewResolution:(request:any)=>this.plugin.previewEngineeringResolution(request),recordResolution:(review:any)=>this.plugin.recordEngineeringResolution(review),openExisting:(path:string)=>{
        const file=this.plugin.app.vault.getAbstractFileByPath(path);
        if(file?.extension==="md")void openArtifact(this.plugin.app,file);
        else new obsidian.Notice("MDSE: no existing Markdown note at that path");
      }},id);
      }else area.createEl("p",{text:"Unknown workspace section"});
    };
    workspace.onclick=()=>this.showWorkspace();work.onclick=()=>this.showWorkspace("home");
    workType.onchange=()=>{const id=workType.value;workType.value="";if(!id)return;try{this.app_.setWorkflow(id,(WB.WORKFLOW_ENTRY_LENS as any)[id],"");this.showWorkspace("engineering");}catch(e:any){new obsidian.Notice(String(e?.message??e));}};
    flowSelect.onchange=()=>{const id=flowSelect.value;flowSelect.value="";if(id)this.showWorkspace("choose-flow",id);};
    this.plugin.apps.add(this.app_);await this.plugin.attachIndex(this.app_);this.showWorkspace("home");
  }
  async onClose(){this.workspaceMounted?.destroy();this.workspaceMounted=null;this.switchWorkspace=null;if(this.syncListener)this.plugin.syncListeners.delete(this.syncListener);this.syncLabel=null;this.syncListener=null;this.plugin.apps.delete(this.app_);this.app_?.destroy();}
}

class TableView extends obsidian.ItemView {
  plugin: any; app_: any = null; lens = "tables";
  constructor(leaf: any, plugin: any) { super(leaf); this.plugin = plugin; }
  getViewType() { return TABLE; }
  getDisplayText() { return "MDSE " + (WB.LENSES.find(([k]) => k === this.lens)?.[1] ?? "table"); }
  getIcon() { return "table"; }
  getState() { return { lens: this.lens }; }
  async setState(state: any, result: any) { if (state?.lens) { this.lens = state.lens; this.app_?.setLens(this.lens); } await super.setState?.(state, result); }
  async onOpen() {
    this.contentEl.empty(); this.contentEl.style.padding = "0"; this.contentEl.style.height = "100%";
    this.app_ = WB.mountPanel(this.contentEl, hostFor(this.plugin), { mode: "main", lens: this.lens });
    this.plugin.apps.add(this.app_);
    await this.plugin.attachIndex(this.app_);
  }
  async onClose() { this.plugin.apps.delete(this.app_); this.app_?.destroy(); }
}

/** WKB-088: an external PDF in its own tab — every page, zoom, page jump and text search. The file comes from the
 * computer's cache or its folder (WKB-086); nothing is copied into the vault. */
class ExtPdfView extends obsidian.ItemView {
  plugin: any; st: any = {}; doc: any = null; scale = 0; texts: Map<number, string> = new Map(); observer: any = null; seq = 0;
  constructor(leaf: any, plugin: any) { super(leaf); this.plugin = plugin; }
  getViewType() { return EXT_VIEW; }
  getIcon() { return "file-text"; }
  getDisplayText() { const f = String(this.st?.ref?.file ?? ""); return f ? f.slice(f.lastIndexOf("/") + 1) : "MDSE file"; }
  getState() { return this.st; }
  async setState(state: any, result: any) { this.st = state ?? {}; this.scale = 0; await super.setState?.(state, result); await this.draw(); }
  async onOpen() { if (this.st?.ref) await this.draw(); }
  async onClose() { this.observer?.disconnect?.(); this.doc?.destroy?.(); }
  async draw() {
    const my = ++this.seq, el = this.contentEl; el.empty(); this.observer?.disconnect?.(); this.texts.clear();
    const ref = this.st?.ref; if (!ref) { el.createEl("p", { text: "No file selected." }); return; }
    const bar = el.createDiv({ cls: "mdse-ext-bar" }); bar.style.cssText = "display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:6px;border-bottom:1px solid var(--background-modifier-border);position:sticky;top:0;background:var(--background-primary);z-index:2";
    const say = el.createDiv({ cls: "setting-item-description" }); say.style.padding = "2px 8px";
    const pages = el.createDiv({ cls: "mdse-ext-pages" }); pages.style.cssText = "padding:8px;overflow:auto";
    let v: any; try { v = await this.plugin.extViewFor(ref); } catch (e: any) { say.setText("Could not read the file: " + String(e?.message ?? e)); return; }
    if (my !== this.seq) return;
    if (!v.bytes || v.state!=="ok") { say.setText(v.reason); return; }
    say.setText(ref.root+": "+ref.file+" · verified at source"+(ref.rev?" · revision "+ref.rev:""));
    if (!/\.pdf$/i.test(ref.file)) { const img = pages.createEl("img"); img.src = URL.createObjectURL(new Blob([v.bytes as Uint8Array<ArrayBuffer>])); img.style.maxWidth = "100%"; return; }
    const pdfjs = await obsidian.loadPdfJs(); this.doc?.destroy?.(); this.doc = await pdfjs.getDocument({ data: v.bytes }).promise;
    if (my !== this.seq) return;
    const doc = this.doc, first = (await doc.getPage(1)).getViewport({ scale: 1 }), width = () => Math.max(320, (pages.clientWidth || 900) - 24);
    if (!this.scale) this.scale = width() / first.width;
    const pageIn = bar.createEl("input", { type: "number" }) as HTMLInputElement; pageIn.min = "1"; pageIn.max = String(doc.numPages); pageIn.style.width = "4.5em"; pageIn.setAttribute("aria-label", "Page");
    bar.createSpan({ text: `of ${doc.numPages}` });
    const zoom = (f: number) => { this.scale = f > 0 ? this.scale * f : width() / first.width; const at = Number(pageIn.value) || 1; build(); go(at); };
    bar.createEl("button", { text: "−" }).onclick = () => zoom(1 / 1.25); bar.createEl("button", { text: "+" }).onclick = () => zoom(1.25); bar.createEl("button", { text: "Fit width" }).onclick = () => zoom(0);
    const find = bar.createEl("input", { type: "text", placeholder: "Find text" }) as HTMLInputElement, found = bar.createSpan({ cls: "setting-item-description" });
    const copy = bar.createEl("button", { text: "Copy link to page" });
    if (v.state !== "offline") bar.createEl("button", { text: "Open in default app" }).onclick = () => { this.plugin.openExternal(ref).catch((e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)); };
    const slots: HTMLElement[] = [], drawn = new Set<number>();
    const renderPage = async (i: number) => {
      if (drawn.has(i)) return; drawn.add(i);
      const page = await doc.getPage(i), dpr = window.devicePixelRatio || 1, vp = page.getViewport({ scale: this.scale * dpr }), c = document.createElement("canvas");
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); c.style.width = `${Math.floor(vp.width / dpr)}px`; c.style.display = "block";
      await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; slots[i - 1]?.replaceChildren(c);
    };
    const build = () => {
      this.observer?.disconnect?.(); pages.empty(); slots.length = 0; drawn.clear();
      const h = Math.floor(first.height * this.scale), w = Math.floor(first.width * this.scale);
      const IO = (window as any).IntersectionObserver;
      this.observer = IO ? new IO((es: any[]) => { for (const e of es) if (e.isIntersecting) renderPage(Number(e.target.dataset.page)).catch(() => undefined); }, { root: pages, rootMargin: "800px" }) : null;
      for (let i = 1; i <= doc.numPages; i++) {
        const slot = pages.createDiv({ cls: "mdse-ext-page" }); slot.dataset.page = String(i); slot.id = "mdse-page-" + i;
        slot.style.cssText = `min-height:${h}px;width:${w}px;margin:0 auto 10px;background:var(--background-secondary)`; slots.push(slot);
        if (this.observer) this.observer.observe(slot); else if (i <= 3) renderPage(i).catch(() => undefined);
      }
    };
    const go = (n: number) => { const i = Math.min(Math.max(1, Math.floor(n) || 1), doc.numPages); pageIn.value = String(i); this.st = { ...this.st, page: i }; slots[i - 1]?.scrollIntoView?.({ block: "start" }); renderPage(i).catch(() => undefined); };
    pageIn.onchange = () => go(Number(pageIn.value));
    copy.onclick = () => { const link = WB.extScopedPageLink(ref, Number(pageIn.value) || 1); navigator.clipboard?.writeText(link).then(() => new obsidian.Notice("MDSE: link copied — paste it into any note."), () => new obsidian.Notice("MDSE: " + link, 12000)); };
    let hits: number[] = [], at = -1, asked = "";
    const search = async () => {
      const q = find.value.trim().toLowerCase(); if (!q) { found.setText(""); return; }
      if (q !== asked) {
        asked = q; hits = []; at = -1; found.setText("Searching…");
        for (let i = 1; i <= doc.numPages; i++) {
          if (!this.texts.has(i)) { const tc = await (await doc.getPage(i)).getTextContent(); this.texts.set(i, tc.items.map((x: any) => x.str ?? "").join(" ").toLowerCase()); }
          if (this.texts.get(i)!.includes(q)) hits.push(i);
        }
      }
      if (!hits.length) { found.setText("Not found (text in drawings that are only pictures cannot be searched)."); return; }
      at = (at + 1) % hits.length; go(hits[at]!); found.setText(`On ${hits.length} page(s): ${hits.slice(0, 12).join(", ")}${hits.length > 12 ? "…" : ""} · showing ${hits[at]} (Enter for next)`);
    };
    find.onkeydown = (e: KeyboardEvent) => { if (e.key === "Enter") search().catch(() => found.setText("Search failed.")); };
    build(); go(Number(this.st?.page) || 1);
  }
}

class WorkbenchLocalRecoveryModal extends obsidian.Modal {
  constructor(app:any){super(app);}
  async onOpen(){
    this.contentEl.empty();
    try{
      const a=this.app.vault.adapter,SQL=await initSqlJs({wasmBinary:WB.base64Bytes(SQLJS_WASM_B64)});
      await WB.renderLocalDbRecovery(this.contentEl,{
        list:async(root:string)=>(await a.exists(root))?a.list(root):{files:[],folders:[]},
        read:async(path:string)=>(await a.exists(path))?new Uint8Array(await a.readBinary(path)):null
      },WB.WB_DB_PATH,(bytes:Uint8Array)=>WB.openWorkbenchDb(SQL,bytes));
    }catch(e){this.contentEl.createEl("p",{text:"Recovery inspection held: "+(e instanceof Error?e.message:String(e))});}
  }
  onClose(){this.contentEl.empty();}
}
module.exports = class MdseWorkbench extends obsidian.Plugin {
  // Set only by a future trusted desktop entrypoint, never from vault settings,
  // an environment-selected module, or a native candidate's own observations.
  private desktopDirectoryHost?: {portFor(root:string,scope:"vault"|"redline-output"):any};
  private directoryWritePort(root:string,scope:"vault"|"redline-output"="vault"){
    return WB.resolveDesktopDirectoryPort(require("fs"),require("path"),root,scope,(globalThis as any).process?.platform,this.desktopDirectoryHost);
  }
  files: Map<string, string> = new Map(); ix: any = null; building: Promise<void> | null = null; apps: Set<any> = new Set(); selected = ""; rebuildTimer: any = null;
  preview: { path: string; fileName: string; edgeIds: Set<string>; saveFolder?: string; discovery?: { workflow: "document" | "define" | "structure" | "verify"; all: boolean } } | null = null; previews: Map<string, { path: string; fileName: string; edgeIds: Set<string>; saveFolder?: string; discovery?: { workflow: "document" | "define" | "structure" | "verify"; all: boolean } }> = new Map(); previewSeq = 0; previewSession=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join(""); settings: { defaultFolder: string; lastFolder: string; popout: boolean; extRoots: any[]; dbOwner:string; syncRemote:string; syncBranch:string; syncSeconds:number; syncEnabled:boolean; syncRoots:string; syncExtensions:string; extCacheGb:number } = { defaultFolder: "", lastFolder: "", popout: false, extRoots: [], extCacheGb: 2,dbOwner:"",syncRemote:"origin",syncBranch:"",syncSeconds:60,syncEnabled:false,syncRoots:"",syncExtensions:"" };
  flowDb: any = null; flowDbTimer: any = null; rebuilding = false;
  author = ""; drawTimer: any = null; drawBusy: Set<string> = new Set(); drawQueue: Promise<void> = Promise.resolve();

  // Desktop monitor only: no Git mutation. Shared gate covers planned note and shared DB transactions.
  syncGate:any=new WB.SyncGate();
  syncController:any=null;
  syncListeners:Set<()=>void>=new Set();
  syncStatus:{phase:string;detail:string;checkedAt:string|null}={phase:"idle",detail:"Configure the Git collaboration target in Workbench settings",checkedAt:null};
  syncEpoch=0;
  syncPublish(s:{phase:string;detail:string;checkedAt:string|null}){this.syncStatus=s;for(const fn of this.syncListeners){try{fn();}catch{/* view closed */}}}
  makeGitRunner(){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Git monitoring requires a desktop file-system vault");
    const fs=require("fs"), cp=require("child_process"), root=fs.realpathSync(a.getBasePath());
    const processEnv=(globalThis as any).process.env;
    const env={...processEnv,GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never"};
    for(const key of Object.keys(env))if(/^(GIT_DIR|GIT_WORK_TREE|GIT_COMMON_DIR|GIT_INDEX_FILE|GIT_OBJECT_DIRECTORY|GIT_ALTERNATE_OBJECT_DIRECTORIES|GIT_CONFIG(?:_.*)?)$/.test(key))delete env[key];
    const runner={run:(args:readonly string[])=>new Promise<{code:number;stdout:string}>((resolve,reject)=>{
      const network=args.includes("ls-remote")||args.includes("fetch");
      cp.execFile("git",[...args],{cwd:root,env,encoding:"utf8",timeout:args.includes("fetch")?60000:network?15000:5000,killSignal:"SIGKILL",maxBuffer:8*1024*1024,windowsHide:true},(err:any,stdout:string)=>{
        if(!err){resolve({code:0,stdout});return;}
        if(typeof err.code==="number"){resolve({code:err.code,stdout});return;}
        if(network&&err.killed){resolve({code:124,stdout:""});return;}
        reject(Error(err.code==="ENOENT"?"Git executable not found":"Git command failed or timed out"));
      });
    }),sameRoot:async(p:string)=>WB.sameGitDirectory(fs,p,root),exists:async(p:string)=>{try{await fs.promises.access(p);return true;}catch(e:any){if(e?.code==="ENOENT")return false;throw Error("Cannot inspect Git operation state");}}};
    return {runner,root,fs};
  }
  makeSyncController(remote:string,branch:string,seconds:number,epoch:number){
    const {runner}=this.makeGitRunner();
    const adapter=WB.gitReadAdapter(runner,{remote,branch});
    return new WB.SyncController({...adapter,coordinate:(fn:()=>Promise<any>)=>this.coordinateWorkspace("sync-observation",fn),now:()=>new Date(),schedule:(cb:()=>void,ms:number)=>{const id=window.setTimeout(cb,ms);return()=>window.clearTimeout(id);},changed:(s:any)=>{if(epoch===this.syncEpoch)this.syncPublish(s);}},this.syncGate,seconds*1000);
  }
  resetSync(){
    this.syncEpoch++;this.syncController?.stop();this.syncController=null;
    if(!this.settings.syncBranch){this.syncPublish({phase:"idle",detail:"Configure the Git collaboration target in Workbench settings",checkedAt:null});return;}
    try{this.syncController=this.makeSyncController(this.settings.syncRemote,this.settings.syncBranch,this.settings.syncSeconds,this.syncEpoch);this.syncPublish(this.syncController.status);if(this.settings.syncEnabled)this.syncController.start();}
    catch(e:any){this.syncPublish({phase:"error",detail:String(e?.message??e),checkedAt:null});}
  }
  async setSyncSettings(remote:string,branch:string,seconds:number,enabled:boolean,roots:string,extensions:string){
    WB.parseCollaborationPolicy(roots,extensions);
    if(!Number.isSafeInteger(seconds)||seconds<5||seconds>3600)throw Error("Interval must be 5–3600 seconds");
    if(branch)this.makeSyncController(remote,branch,seconds,this.syncEpoch);
    else if(enabled)throw Error("Configure the shared branch before enabling monitoring");
    Object.assign(this.settings,{syncRemote:remote,syncBranch:branch,syncSeconds:seconds,syncEnabled:enabled,syncRoots:roots,syncExtensions:extensions});await this.saveSettings();this.resetSync();
  }
  gitJournalStore(runner:any,root:string,fs:any,archive=false){
    const path=require("path");
    const folder=archive?".mdse/resolution-plans":".mdse/sync-journal";
    const entryPattern=archive?/^\.mdse\/resolution-plans\/[A-Za-z0-9_-]{12,100}\.json$/:/^\.mdse\/sync-journal\/[A-Za-z0-9_-]{12,100}\.(intent|outcome|resolution)\.json$/;
    const journalPath=async(p:string)=>{
      if(p!==folder&&!entryPattern.test(p))throw Error("Invalid journal path");
      let at=root;
      for(const part of p.split("/")){
        at=path.join(at,part);
        try{
          const st=await fs.promises.lstat(at);
          if(st.isSymbolicLink())throw Error("Journal symlink not permitted");
          if(at===path.join(root,p)){if(p===folder?!st.isDirectory():!st.isFile()||st.size>2*1024*1024)throw Error("Invalid journal entry");}
          else if(!st.isDirectory())throw Error("Invalid journal folder");
        }catch(e:any){if(e?.code==="ENOENT")return null;throw e;}
      }
      return at;
    };
    const create=async(p:string,content:string)=>{
      if(!(archive?entryPattern.test(p):/^\.mdse\/sync-journal\/[A-Za-z0-9_-]{12,100}\.resolution\.json$/.test(p)))throw Error("Desktop journal currently permits recovery records and separate resolution plans only");
      if(new TextEncoder().encode(content).length>2*1024*1024)throw Error("Local archive exceeds record size limit");
      const ignored=await runner.run(["--no-optional-locks","check-ignore","--no-index","--",p]),tracked=await runner.run(["--no-optional-locks","ls-files","--",folder]);
      if(ignored.code!==0||tracked.code!==0||tracked.stdout.length)throw Error("Journal must be ignored and untracked");
      const writer=WB.desktopEvidenceWriter(fs,path,root,this.directoryWritePort(root));
      writer.flush(root);
      let at=root;
      for(const part of folder.split("/"))at=writer.ensureChild(at,part);
      if(await journalPath(p)!==null)throw Error("Journal record exists");
      await writer.createExclusive(path.join(root,p),content);
    };
    return {create,read:async(p:string)=>{const f=await journalPath(p);return f===null?null:fs.promises.readFile(f,"utf8");},
      list:async(p:string)=>{const f=await journalPath(p);if(f===null)return [];const names:string[]=await fs.promises.readdir(f);if(names.length>2000)throw Error("Journal review limit exceeded");return names;}};
  }
  async previewEngineeringHandoff(request:any,observe:boolean){
    await this.ensureIndex();if(!this.ix)throw Error("Model unavailable");
    if(this.rebuilding||this.indexRebuilder.busy())throw Error("Model index updating; refresh when complete");
    const policy=WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions);
    if(!policy)throw Error("Configure explicit Git publication roots and extensions first");
    const epoch=this.syncEpoch,author=this.author,files=new Map(this.files),ix=this.ix,{runner,root,fs}=this.makeGitRunner(),path=require("path");
    const read=async(rel:string)=>{
      if(!WB.publicationPathAllowed(rel,policy))throw Error("Path outside publication scope");
      let at=root;const parts=rel.split("/");
      for(const [i,part] of parts.entries()){
        const names=await fs.promises.readdir(at);
        if(names.some((n:string)=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Aliased source path");
        at=path.join(at,part);let st;
        try{st=await fs.promises.lstat(at);}catch(e:any){if(e?.code==="ENOENT")return null;throw e;}
        if(st.isSymbolicLink()||(i<parts.length-1?!st.isDirectory():!st.isFile()||st.nlink!==1))throw Error("Unsafe source path");
      }
      const before=await fs.promises.lstat(at);
      if(before.size>64*1024*1024)throw Error("Source exceeds handoff inspection limit");
      const handle=await fs.promises.open(at,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));
      try{
        const opened=await handle.stat();
        if(opened.dev!==before.dev||opened.ino!==before.ino||opened.size!==before.size||opened.nlink!==1)throw Error("Source changed before read");
        const bytes=await handle.readFile(),after=await handle.stat(),current=await fs.promises.lstat(at);
        if(bytes.length!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs||current.dev!==before.dev||current.ino!==before.ino||current.mtimeMs!==after.mtimeMs||current.ctimeMs!==after.ctimeMs)throw Error("Source changed during read");
        return {sha256:new WB.Sha256().update(new Uint8Array(bytes)).hex(),bytes:bytes.length};
      }finally{await handle.close();}
    };
    const uid=WB.workspaceVaultUid(await this.app.vault.adapter.read(".vault.yaml"));
    const git=await this.reviewCollaboration(observe);
    const staged=git.local.head?await WB.publicationReader(runner,policy).staged(git.local.head):[];
    const overview=await this.workspaceOverview();
    if(!overview.journal)throw Error("Workspace integrity inspection unavailable");
    const result=await WB.buildEngineeringHandoff({files,ix,actor:author,vaultUid:uid,request,policy,git,staged,holds:overview.journal.holds,coordination:overview.lease.state},{read});
    const finalGit=await this.reviewCollaboration(false);
    const finalStaged=finalGit.local.head?await WB.publicationReader(runner,policy).staged(finalGit.local.head):[];
    if(epoch!==this.syncEpoch||author!==this.author||ix!==this.ix||this.indexRebuilder.busy()||JSON.stringify(git.local)!==JSON.stringify(finalGit.local)||JSON.stringify(git.changes)!==JSON.stringify(finalGit.changes)||JSON.stringify(staged)!==JSON.stringify(finalStaged))throw Error("Workspace or Git state changed during handoff; prepare again");
    if([...files].some(([p,t])=>this.files.get(p)!==t)||this.files.size!==files.size)throw Error("Working model changed during handoff; refresh");
    return result;
  }
  async reviewCollaboration(observe:boolean){
    const {runner,root,fs}=this.makeGitRunner(), epoch=this.syncEpoch;
    const policy=WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions),store=this.gitJournalStore(runner,root,fs);
    const inspect=()=>WB.collaborationReview(runner,{remote:this.settings.syncRemote,branch:this.settings.syncBranch},this.syncGate,policy,store,observe);
    const result=await (observe?this.coordinateWorkspace("collaboration-review",inspect):inspect());
    if(epoch!==this.syncEpoch)throw Error("Collaboration settings changed; refresh review");
    return result;
  }
  async compareCollaboration(path:string,kind:"index"|"history",heads?:{local:string;comparison:string}){
    const {runner}=this.makeGitRunner(),epoch=this.syncEpoch;
    const result=await WB.compareConflict(runner,{remote:this.settings.syncRemote,branch:this.settings.syncBranch},this.syncGate,path,kind,heads);
    if(epoch!==this.syncEpoch)throw Error("Collaboration settings changed; refresh");
    return result;
  }
  recoveryService(){
    const {runner,root,fs}=this.makeGitRunner();
    return WB.operationRecovery(runner,{remote:this.settings.syncRemote,branch:this.settings.syncBranch},this.syncGate,this.gitJournalStore(runner,root,fs));
  }
  async previewRecovery(id:string){
    const epoch=this.syncEpoch,preview=await this.recoveryService().preview(id);
    if(epoch!==this.syncEpoch)throw Error("Collaboration settings changed; refresh");
    return {epoch,preview};
  }
  async recordRecovery(plan:any){
    if(plan.epoch!==this.syncEpoch)throw Error("Collaboration settings changed; refresh");
    return this.coordinateWorkspace("record-recovery",()=>this.recoveryService().resolve(plan.preview,this.settings.dbOwner));
  }
  engineeringResolutionService(){
    const {runner,root,fs}=this.makeGitRunner(),epoch=this.syncEpoch;
    const target={remote:this.settings.syncRemote,branch:this.settings.syncBranch};
    const policy=WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions);
    if(!policy)throw Error("Configure publication scope before resolution review");
    const store=this.gitJournalStore(runner,root,fs,true);
    const archivePath=(id:string)=>".mdse/resolution-plans/"+id+".json";
    const assertEpoch=()=>{if(epoch!==this.syncEpoch)throw Error("Collaboration settings changed; refresh");};
    return WB.engineeringResolution({
      compare:async(path:string)=>{assertEpoch();return WB.compareConflict(runner,target,new WB.SyncGate(),path,"index");},
      validate:async(path:string,candidate:string)=>{
        assertEpoch();
        const files=new Map<string,string>(),list=this.app.vault.getMarkdownFiles();
        for(let i=0;i<list.length;i+=50){await Promise.all(list.slice(i,i+50).map(async(f:any)=>files.set(f.path,await this.app.vault.read(f))));await tick();assertEpoch();}
        // Snapshot validation is advisory; the desktop cannot exclude independent writers.
        return WB.validateResolutionWorkspace(files,path,candidate,{classes:CLASSES});
      },
      archive:async(id:string,plan:any)=>{assertEpoch();await store.create(archivePath(id),JSON.stringify(plan,null,2)+"\n");},
      readArchive:async(id:string)=>{const s=await store.read(archivePath(id));return s===null?null:JSON.parse(s);},
      operationId:()=>crypto.randomUUID(),canStage:()=>false,
      assertWorkspaceReady:async()=>{await WB.assertWorkspaceJournalReady(fs,require("path"),root,()=>require("child_process"),this.localLogRoot());},
      compareAndStage:async()=>{throw Error("Desktop staging unavailable");}
    },this.syncGate,policy);
  }
  async previewEngineeringResolution(request:any){
    const epoch=this.syncEpoch,plan=await this.engineeringResolutionService().preview({...request,actor:this.settings.dbOwner});
    if(epoch!==this.syncEpoch)throw Error("Collaboration settings changed; refresh");
    return {epoch,plan};
  }
  async recordEngineeringResolution(review:any){
    if(review.epoch!==this.syncEpoch||review.plan.actor!==this.settings.dbOwner)throw Error("Collaboration settings or actor changed; refresh");
    return this.coordinateWorkspace("record-resolution",()=>this.engineeringResolutionService().confirm(review.plan,false));
  }
  async importPackageSnapshot(pack:any){
    const adapter=this.app.vault.adapter,policy=WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions);
    if(!policy)throw Error("Configure explicit publication roots and extensions before desktop import");
    if(typeof adapter.getBasePath!=="function")throw Error("Desktop filesystem vault required");
    const fs=require("fs"),path=require("path"),root=fs.realpathSync(adapter.getBasePath());
    if(!WB.workspaceCoordination(fs,path,root).managed())throw Error("Managed workspace required for coordinated import");
    // Reject symlinks, non-file targets, and case/Unicode aliases before transaction creation.
    for(const w of pack.writes){
      let at=root;
      for(const [i,part] of w.path.split("/").entries()){
        const names:string[]=await fs.promises.readdir(at);
        const matching=names.filter(n=>n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase());
        if(matching.some(n=>n!==part)||matching.length>1)throw Error("Case/Unicode path collision: "+w.path);
        at=path.join(at,part);
        try{const st=await fs.promises.lstat(at);if(st.isSymbolicLink()||(i===w.path.split("/").length-1?!st.isFile():!st.isDirectory()))throw Error("Unsafe import target: "+w.path);}
        catch(e:any){if(e?.code==="ENOENT")break;throw e;}
      }
    }
    const marker=await adapter.read(".vault.yaml"),files=new Map<string,string>(),list=this.app.vault.getMarkdownFiles().filter((f:any)=>WB.importSnapshotPath(f.path));
    for(let i=0;i<list.length;i+=50){await Promise.all(list.slice(i,i+50).map(async(f:any)=>files.set(f.path,await this.app.vault.read(f))));await tick();}
    const attachments=pack.eaEvidence?.attachments??[];
    let attachmentsReady=false;const attachmentIssues:string[]=[];
    if(attachments.length){try{const {host}=this.managedDocumentService();await WB.inspectAttachmentPayloads(host,attachments,(p:string)=>WB.publicationPathAllowed(p,policy));attachmentsReady=true;}catch(e:any){attachmentIssues.push(String(e?.message??e));}}
    const issues=[...await WB.validateImportReview(pack,marker,files,policy,{classes:CLASSES},attachmentsReady,WB.BOM_INTAKE_CATALOG),...attachmentIssues];
    if(pack.bomIntake?.requestRef){const ref=pack.bomIntake.requestRef;const raw=await adapter.read(ref.path);const req=WB.readRequestReference(ref,new Map([[ref.path,raw]]));if(!req||req.flow!=="BOM")issues.push("Original BOM request missing or changed");}
    return {files,issues,marker};
  }
  async bomIntakeContext(value:any){
    const pack=await WB.parseImportPackage(JSON.stringify(value));
    return this.withSyncTransaction(async()=>{const snapshot=await this.importPackageSnapshot(pack);return {files:snapshot.files,marker:snapshot.marker,catalog:WB.BOM_INTAKE_CATALOG,actor:this.author};});
  }
  async previewImportPackageDetailed(value:any){
    const pack=await WB.parseImportPackage(JSON.stringify(value));
    return this.withSyncTransaction(async()=>{const snapshot=await this.importPackageSnapshot(pack);return {issues:snapshot.issues,projection:await WB.projectImportCoverage(pack,snapshot.files)};});
  }
  async previewImportPackage(value:any){
    const pack=await WB.parseImportPackage(JSON.stringify(value));
    return this.withSyncTransaction(async()=>{const snapshot=await this.importPackageSnapshot(pack);return snapshot.issues;});
  }
  importHistoryStore(){
    const a=this.app.vault.adapter,root="_ops/ImportReceipts";
    return {list:async()=>{if(!await a.exists(root))return [];const v=await a.list(root);if(v.folders.length)throw Error("Unexpected import history folders");return v.files.map((p:string)=>p.slice(root.length+1));},
      read:async(p:string)=>{if(!/^(?:_ops\/ImportReceipts\/(?:[a-f0-9]{64}(?:\.(?:intent|reconciliation|resolution))?|IMP-[0-9]{6}-[0-9]{6}-[a-z][a-z-]{2,39})\.json|_ops\/Transactions\/TX-\d+-[a-f0-9]{16}\/receipt\.json)$/.test(p))throw Error("Invalid import history path");
        if(p.startsWith("_ops/Transactions/")&&!await a.exists(p)){const local=this.localLogRoot();if(local)return WB.readWithLocalLogs(require("fs"),require("path"),local,p,async()=>null,(b:Uint8Array)=>new TextDecoder("utf-8",{fatal:true}).decode(b));}
        if(!await a.exists(p))return null;const st=await a.stat(p);if(!st||st.type!=="file"||st.size>64*1024*1024)throw Error("Unsafe or oversized import history record");return a.read(p);},
      inspectHistoricalChild:async(id:string)=>{if(typeof a.getBasePath!=="function")throw Error("Desktop historical child reader required");return WB.transactionEvidenceStore(require("fs"),require("path"),this.localLogRoot()??a.getBasePath()).inspectHistoricalCompletedChild(id);}};
  }
  async readImportNoteSnapshot(){
    const files=new Map<string,string>(),list=this.app.vault.getMarkdownFiles().filter((f:any)=>WB.importSnapshotPath(f.path));
    for(let i=0;i<list.length;i+=50){await Promise.all(list.slice(i,i+50).map(async(f:any)=>files.set(f.path,await this.app.vault.read(f))));await tick();}
    return files;
  }
  // Match the Importer's physical markdown traversal, not the potentially
  // stale Obsidian index. Never follow symlinks or accept case aliases.
  async partRefreshSnapshot(){
    const a=this.app.vault.adapter;if(typeof a.getBasePath!=="function")throw Error("Desktop filesystem vault required");
    const fs=require("fs"),path=require("path"),root=fs.realpathSync(a.getBasePath()),files:Array<[string,string]>=[],seen=new Set<string>();
    const decode=(bytes:Uint8Array)=>new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    const markerStat=await fs.promises.lstat(path.join(root,".vault.yaml"));if(!markerStat.isFile()||markerStat.isSymbolicLink())throw Error("Unsafe vault marker");
    const marker=decode(await fs.promises.readFile(path.join(root,".vault.yaml")));
    const walk=async(at:string,prefix:string,depth:number)=>{
      if(depth>64)throw Error("Vault directory depth exceeded");
      for(const name of await fs.promises.readdir(at)){
        if(name===".git"||name===".obsidian")continue;
        const rel=prefix+name,full=path.join(at,name),key=rel.normalize("NFKC").toLowerCase();
        if(seen.has(key))throw Error("Case/Unicode collision: "+rel);seen.add(key);
        const st=await fs.promises.lstat(full);
        if(st.isSymbolicLink())throw Error("Symlink in vault: "+rel);
        if(st.isDirectory())await walk(full,rel+"/",depth+1);
        else if(/\.md$/i.test(name)&&!/^99_System\/11_Import\/[^/]+\/Replaced\//.test(rel)){
          if(!st.isFile()||st.size>64*1024*1024)throw Error("Unsafe or oversized note: "+rel);
          files.push([rel,decode(await fs.promises.readFile(full))]);
        }
      }
    };
    await walk(root,"",0);
    return {marker,files,root};
  }
  async collectionSnapshot(){
    return this.withReadOnlyTransaction(async()=>{await this.verifyPersonalContext();const s=await this.partRefreshSnapshot(),files=new Map(s.files);return {files,ix:WB.buildIndex(files,{classes:CLASSES})};});
  }
  collectionEntryKind(e:any){
    if(e.root==="vault")return /\.(docx?|xlsx?|csv|txt|html?)$/i.test(e.file)||/(?:datasheet|specification|manual|report|instructions)/i.test(e.file)?"document":"drawing";
    return this.settings.extRoots.find((r:any)=>r.name===e.root&&r.path&&WB.portableDocumentRootAllowed(r.name))?.kind;
  }
  async collectionInventory(force:boolean,progress:(message:string)=>void){
    const got=await this.documentInventory(force,progress);
    return {entries:got.entries.map(e=>({...e,kind:this.collectionEntryKind(e)})).filter(e=>!!e.kind),warnings:got.warnings};
  }
  // Reuse bounded, exact-path, read-only source host used by redline evidence;
  // this path never receives its create or write capability.
  async collectionLinkFingerprint(c:any){
    if(c.kind!==this.collectionEntryKind(c))throw Error("Document root or kind changed; rescan");
    const source=this.extRootOf(c);if(!source?.path)throw Error("Mapped document root unavailable");
    const files=this.redlineFileHost(source.path),binding=JSON.stringify(files.binding()),before=await files.stat(c.file);
    if(!before||before.size<=0||before.size>WB.REDLINE_COPY_LIMIT)throw Error("Document is absent, empty or over the 25 MiB collection limit");
    const bytes=await files.read(c.file),after=await files.stat(c.file);
    if(!bytes||!after||before.size!==after.size||before.mtime!==after.mtime||bytes.length!==after.size||binding!==JSON.stringify(files.binding())||this.extRootOf(c)?.path!==source.path)throw Error("Document or mapped root changed during fingerprinting");
    return {sha256:new WB.Sha256().update(bytes).hex(),size:bytes.length,mtime:Math.round(after.mtime),rootBinding:WB.sha256Text(binding)};
  }
  async openCollectionSource(c:any){
    return this.withReadOnlyTransaction(async()=>{await this.verifyPersonalContext();const identity=await this.collectionLinkFingerprint(c);await this.openVerifiedDocument({...c,...identity});});
  }
  async collectionLinks(selected:any[],at:string,actor:string){
    const s=await this.partRefreshSnapshot();if(!this.personal?.uid&&WB.edAuthor(s.marker)!==actor)throw Error("Selected author changed; restart Obsidian");
    const files=new Map(s.files),ix=WB.buildIndex(files,{classes:CLASSES});
    const plan=await WB.prepareCollectionLinks(ix,files,selected,actor,at,(c:any)=>this.collectionLinkFingerprint(c));
    return {plan,s};
  }
  async previewCollectionLinks(selected:any[]){
    return this.withReadOnlyTransaction(async()=>{await this.verifyPersonalContext();return (await this.collectionLinks(selected,new Date().toISOString(),this.author)).plan;});
  }
  async applyCollectionLinks(preview:any){
    const guarded=()=>this.withEngineeringMutation(async()=>{
      await this.managedTransactionEvidence();
      if(preview.actor!==this.author)throw Error("Reviewing author changed");
      const {plan,s}=await this.collectionLinks(preview.associations.map((x:any)=>x.candidate),preview.at,this.author);
      if(plan.fingerprint!==preview.fingerprint)throw Error("Document association or source bytes changed; preview again");
      const fs=require("fs"),path=require("path"),managed=WB.workspaceCoordination(fs,path,s.root).managed(),policy=managed?WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions):null;
      if(managed&&(!policy||plan.plan.writes.some((w:any)=>!WB.publicationPathAllowed(w.path,policy))))throw Error("Association targets outside configured publication policy");
      // Source reads may take time: require identical physical snapshot and exact
      // target preimages. The existing transaction independently checks/readbacks.
      const latest=await this.partRefreshSnapshot(),prior=new Map(s.files);
      if(latest.marker!==s.marker||latest.root!==s.root||latest.files.length!==prior.size||latest.files.some(([p,t])=>prior.get(p)!==t))throw Error("Vault changed during collection; preview again");
      await this.runNoteTransaction("Reviewed engineering document links / "+plan.fingerprint,plan.plan.writes,undefined,true);
      return "Linked and verified "+plan.associations.length+" document association(s) on "+plan.plan.writes.length+" note(s). No files copied, moved or released.";
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async captureCollectionEvidence(requestText:string,mapText:string,mapSha:string,expected?:string){
    return this.withReadOnlyTransaction(async()=>{
      await this.verifyPersonalContext();
      const actor=this.author,s=await this.partRefreshSnapshot(),uid=WB.workspaceVaultUid(s.marker);
      if(!uid||WB.vaultSchemaOf(s.marker)!==WB.CURRENT_VAULT_SCHEMA||!(/^[a-z][a-z-]{12}$/).test(actor)||!this.personal?.uid&&WB.edAuthor(s.marker)!==actor)throw Error("Select registered author in initialized vault");
      if(new TextEncoder().encode(requestText).length>16*1024*1024||new TextEncoder().encode(mapText).length>1024*1024||WB.sha256Text(mapText)!==mapSha)throw Error("Exact UTF-8 request / location map required");
      const selection=WB.validatePartRefreshRequest(JSON.parse(requestText),s.files);
      if(!selection.references.length)throw Error("Select exact linked evidence references");
      const mapped=WB.desktopMappedLocations(JSON.parse(mapText),uid,s.root,selection.requestedRoots);
      const fs=require("fs"),path=require("path"),roots=new Map<string,{host:any;binding:string;real:string}>(),overlaps=(a:string,b:string)=>{const x=a.normalize("NFKC").toLowerCase(),y=b.normalize("NFKC").toLowerCase();return x===y||x.startsWith(y+path.sep)||y.startsWith(x+path.sep);};
      for(const [id,p] of mapped){
        const configured=this.extRootOf({root:id});if(!configured?.path||path.resolve(configured.path).normalize("NFKC").toLowerCase()!==path.resolve(p).normalize("NFKC").toLowerCase())throw Error("Configure the mapped source root first: "+id);
        const real=fs.realpathSync(p);if(overlaps(real,s.root)||[...roots.values()].some(x=>overlaps(x.real,real)))throw Error("Mapped evidence roots overlap");
        const host=this.redlineFileHost(p),binding=JSON.stringify(host.binding());roots.set(id,{host,binding,real});
      }
      const evidence=await WB.collectPartRefreshCaptured(selection,async(ref:any)=>{
        const r=roots.get(ref.root);if(!r||r.binding!==JSON.stringify(r.host.binding()))throw Error("Mapped evidence root changed");
        const bytes=await r.host.read(ref.file);if(!bytes||r.binding!==JSON.stringify(r.host.binding()))throw Error("Pinned document unavailable or changed");
        return bytes;
      });
      const latest=await this.partRefreshSnapshot(),prior=new Map(s.files);
      if(latest.marker!==s.marker||latest.root!==s.root||latest.files.length!==prior.size||latest.files.some(([p,t])=>prior.get(p)!==t)||actor!==this.author||
        [...roots].some(([id,r])=>{const configured=this.extRootOf({root:id});return !configured?.path||fs.realpathSync(configured.path)!==r.real||r.binding!==JSON.stringify(r.host.binding());}))throw Error("Vault, author or mapped root changed; prepare again");
      const manifest=WB.makePartRefreshManifest(selection,evidence,{vaultUid:uid,reviewer:actor,locationMapSha256:mapSha,requestFileSha256:WB.sha256Text(requestText)});
      // The archived request is the actual original byte string (no reformat).
      const fingerprint=WB.sha256Text(JSON.stringify([manifest,WB.sha256Text(s.marker),[...roots].map(([id,r])=>[id,r.binding])]));
      if(expected===undefined)return {manifest,fingerprint};
      if(fingerprint!==expected)throw Error("Evidence changed since preview");
      const enc=new TextEncoder(),entries:Array<[string,Uint8Array]>=[["Part_Refresh_Request.json",enc.encode(requestText)],["Evidence_Manifest.json",enc.encode(JSON.stringify(manifest,null,2))],["AI_REVIEW_INSTRUCTIONS.txt",enc.encode(WB.PART_REFRESH_AI_INSTRUCTIONS)],...evidence.files.map((f:any)=>[f.path,f.bytes] as [string,Uint8Array])];
      const bytes=MDSE.zip(entries);if(MDSE.verifyZip(bytes,entries).files!==entries.length)throw Error("Private evidence ZIP verification failed");
      return {manifest,fingerprint,bytes};
    });
  }
  async reviewCollectionRefresh(input:any,sources:File[]){
    return this.withReadOnlyTransaction(async()=>{await this.verifyPersonalContext();const s=await this.partRefreshSnapshot();if(!this.personal?.uid&&WB.edAuthor(s.marker)!==this.author)throw Error("Selected author changed; restart Obsidian");return WB.reviewPartRefreshCollection(input,sources,s.files,s.marker,this.author);});
  }
  async prepareCollectionRefresh(input:any,sources:File[],rows:number[],expected:string){
    return this.withReadOnlyTransaction(async()=>{await this.verifyPersonalContext();const s=await this.partRefreshSnapshot();if(!this.personal?.uid&&WB.edAuthor(s.marker)!==this.author)throw Error("Selected author changed; restart Obsidian");return WB.preparePartRefreshCollection(input,sources,s.files,s.marker,this.author,rows,expected);});
  }
  async previewPartRefresh(text:string,sources:File[]){
    return this.withReadOnlyTransaction(async()=>{
      await this.verifyPersonalContext();
      const snapshot=await this.partRefreshSnapshot();
      if(!this.personal?.uid&&WB.edAuthor(snapshot.marker)!==this.author)throw Error("Selected author changed; restart Obsidian");
      return WB.verifyPartRefreshHandoff(text,sources,snapshot.files,snapshot.marker,this.author);
    });
  }
  async applyPartRefresh(text:string,sources:File[],fingerprint:string,undoOf?:string):Promise<{message:string;undo?:()=>Promise<string>}>{
    const guarded=()=>this.withEngineeringMutation(async()=>{
      await this.managedTransactionEvidence();
      const actor=this.author,snapshot=await this.partRefreshSnapshot();
      if(!this.personal?.uid&&WB.edAuthor(snapshot.marker)!==actor)throw Error("Selected author changed; restart Obsidian");
      const result=await (undoOf?WB.verifyPartRefreshReversal:WB.verifyPartRefreshHandoff)(text,sources,snapshot.files,snapshot.marker,actor);
      if(result.fingerprint!==fingerprint)throw Error("Handoff changed since preview");
      const fs=require("fs"),path=require("path"),managed=WB.workspaceCoordination(fs,path,snapshot.root).managed();
      if(undoOf){
        const witness=WB.transactionEvidenceStore(fs,path,this.localLogRoot()??snapshot.root).inspectHistoricalCompletedChild(undoOf);
        if(witness.actor!==actor||witness.terminalKind!=="receipt"||witness.targets.length!==result.writes.length)throw Error("Undo requires original completed transaction receipt");
        for(const w of result.writes){
          const prior=witness.targets.find((x:any)=>x.path===w.path);
          if(!prior||prior.beforeHash!==await WB.importPackageHash(w.after)||prior.afterHash!==await WB.importPackageHash(w.before))throw Error("Undo receipt does not match original exact changes");
        }
      }
      const policy=managed?WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions):null;
      if(managed&&(!policy||result.writes.some((w:any)=>!WB.publicationPathAllowed(w.path,policy))))throw Error("Refresh targets outside configured publication policy");
      // Source-byte verification may take time. Reject any intervening model
      // change and use the existing transaction's per-target compare/readback.
      const latest=await this.partRefreshSnapshot(),prior=new Map(snapshot.files);
      if(latest.marker!==snapshot.marker||latest.root!==snapshot.root||actor!==this.author||latest.files.length!==prior.size||latest.files.some(([p,t])=>prior.get(p)!==t))throw Error("Physical vault changed during review; prepare again");
      for(const w of result.writes){
        const target=path.join(snapshot.root,w.path),raw=await fs.promises.readFile(target,"utf8");
        if(raw!==w.before)throw Error("Exact target bytes differ: "+w.path);
        const f=this.app.vault.getAbstractFileByPath(w.path);if(!f||await this.app.vault.read(f)!==w.before)throw Error("Obsidian target differs from physical vault: "+w.path);
      }
      const id="TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
      await this.runNoteTransaction((undoOf?"Undo reviewed part refresh "+undoOf+" / ":"Reviewed part refresh ")+result.fingerprint,result.writes,{id,actor});
      return {message:(undoOf?"Undone and verified ":"Applied and verified ")+result.writes.length+" note(s), "+result.rows.length+" parameter(s). Transaction "+id+"; inspect Transactions for retained evidence. No release or publication.",...(undoOf?{}:{undo:async()=>{const r=await this.applyPartRefresh(text,sources,fingerprint,id);return r.message;}})};
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async importHistory(){return this.withReadOnlyTransaction(()=>WB.inspectImportHistory(this.importHistoryStore()));}
  async inspectImport(fingerprint:string){return this.withReadOnlyTransaction(async()=>{
    const store=this.importHistoryStore(),files=await this.readImportNoteSnapshot(),snapshot=await WB.reviewImportHistory(store,fingerprint,files,new Date().toISOString());
    const states=await this.importAttachmentStates(snapshot.intent);if(states)snapshot.current.attachmentStates=states;
    const a=this.app.vault.adapter;
    if(snapshot.historical===null&&typeof a.getBasePath==="function"){
      const evidence=WB.transactionEvidenceStore(require("fs"),require("path"),a.getBasePath());
      return {...snapshot,parentEligibility:await WB.reviewImportParentRecovery(store,fingerprint,files,states,(id:string)=>evidence.inspectCompletedChild(id))};
    }
    return snapshot;
  });}
  async importAttachmentStates(intent:any){
    const witnesses=intent.eaEvidence?.attachments??[];if(!witnesses.length)return undefined;
    const {host}=this.managedDocumentService(true),result=[];
    for(const w of witnesses){try{const bytes=await host.read(w.path);result.push({path:w.path,state:bytes===null?"missing":await WB.verifyDocumentBytes(bytes,w)?"present":"differs"});}catch{result.push({path:w.path,state:"held"});}}
    return result;
  }
  async recoverImport(fingerprint:string,reason:string){
    const actor=this.settings.dbOwner;
    const guarded=()=>this.withSyncTransaction(async()=>{
      const a=this.app.vault.adapter;if(typeof a.getBasePath!=="function"||!WB.workspaceCoordination(require("fs"),require("path"),a.getBasePath()).managed())throw Error("Managed desktop workspace required");
      const store=this.importHistoryStore(),files=await this.readImportNoteSnapshot(),at=new Date().toISOString();
      const snapshot=await WB.reviewImportHistory(store,fingerprint,files,at);
      const record=await WB.prepareImportRecovery(store,fingerprint,files,actor,reason,at,await this.importAttachmentStates(snapshot.intent));
      const latest=await WB.prepareImportRecovery(store,fingerprint,await this.readImportNoteSnapshot(),actor,reason,at,await this.importAttachmentStates(snapshot.intent));
      if(JSON.stringify(latest)!==JSON.stringify(record))throw Error("Recovery evidence changed; inspect again");
      await this.createImportEvidence("_ops/ImportReceipts/"+fingerprint+".reconciliation.json",record);
      return "Current reconciliation evidence recorded; historical row coverage not reconstructed. No engineering notes changed.";
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async createImportEvidence(path:string,value:any){
    if(!/^_ops\/ImportReceipts\/[a-f0-9]{64}\.(intent|reconciliation)\.json$/.test(path))throw Error("Invalid import evidence path");
    const a=this.app.vault.adapter,fs=require("fs"),p=require("path"),root=fs.realpathSync(a.getBasePath()),text=JSON.stringify(value);
    if(new TextEncoder().encode(text).length>64*1024*1024)throw Error("Import evidence exceeds local size limit");
    const writer=WB.desktopEvidenceWriter(fs,p,root,this.directoryWritePort(root));
    writer.flush(root);
    let at=root;
    for(const part of ["_ops","ImportReceipts"])at=writer.ensureChild(at,part);
    await writer.createExclusive(p.join(root,path),text);
    if(await fs.promises.readFile(p.join(root,path),"utf8")!==text)throw Error("Import evidence readback failed");
  }
  async decideImportPackage(value:any,approve:boolean){
    const pack=await WB.parseImportPackage(JSON.stringify(value)),actor=this.settings.dbOwner;
    if(!/^[A-Za-z0-9_-]{3,80}$/.test(actor))throw Error("Configure your explicit shared database owner code before import decisions");
    const guarded=()=>this.withEngineeringMutation(async()=>{
      await this.managedTransactionEvidence();
      const {files,issues}=await this.importPackageSnapshot(pack);
      if(approve&&issues.length)throw Error("Import validation blocked: "+issues.slice(0,10).join("; "));
      const history=await WB.inspectImportHistory(this.importHistoryStore());
      if(history.some((h:any)=>h.fingerprint===pack.fingerprint))throw Error("This package already has evidence; inspect import history");
      if(history.some((h:any)=>h.state==="unresolved"))throw Error("Unresolved prior import; inspect history before applying another package");
      const base="_ops/ImportReceipts/"+pack.fingerprint,path=base+".json";
      const txId="TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
      const at=new Date().toISOString(),decision=approve?"approved":"denied";
      const intent={schema:2,packageFingerprint:pack.fingerprint,txId,decision,actor,preparer:pack.actor,at,sources:pack.sources,vaultFingerprint:pack.vaultFingerprint,targets:await Promise.all(pack.writes.map(async(w:any)=>({path:w.path,beforeHash:w.before===null?null:await WB.importPackageHash(w.before),afterHash:await WB.importPackageHash(w.after)}))),rowEvidence:pack.rowEvidence??null,...(pack.eaEvidence?{eaEvidence:{...pack.eaEvidence,attachments:pack.eaEvidence.attachments.map(({data,...w}:any)=>w)}}:{})};
      const evidence=JSON.stringify({schema:2,packageFingerprint:pack.fingerprint,txId,decision,actor,preparer:pack.actor,at,sources:pack.sources,vaultFingerprint:pack.vaultFingerprint,snapshotFingerprint:pack.snapshotFingerprint,paths:pack.writes.map((w:any)=>w.path),proposalReport:pack.proposalReport,...(pack.bomIntake?{bomIntake:pack.bomIntake}:{})},null,2);
      const writes:Array<{path:string;before:string|null;after:string}>=approve?pack.writes.slice():[];
      if(approve){
        // The existing numbering policy remains authoritative. Include its current records.
        for(const p of [WB.NUMBER_POLICY_PATH,WB.NUMBER_REGISTER_PATH]){const f=this.app.vault.getAbstractFileByPath(p);if(f)files.set(p,await this.app.vault.read(f));}
        const numbered=WB.withNumberRegister(files,writes,actor,new Date());
        writes.splice(0,writes.length,...numbered);
      }
      writes.push({path,before:null,after:evidence});
      await this.createImportEvidence(base+".intent.json",intent);
      if(approve&&pack.eaEvidence?.attachments.length){const {host,policy}=this.managedDocumentService();await WB.createAttachmentPayloads(host,pack.eaEvidence.attachments,(p:string)=>WB.publicationPathAllowed(p,policy));}
      await this.runNoteTransaction("Import package "+pack.fingerprint+" / "+decision+" by "+actor,writes,{id:txId,actor});
      const current=await this.readImportNoteSnapshot();
      const reconciliation=await WB.reconcileImportIntent(intent,current,new Date().toISOString(),await this.importAttachmentStates(intent));
      await this.createImportEvidence(base+".reconciliation.json",reconciliation);
      if((approve&&reconciliation.attachmentStates?.some((s:any)=>s.state!=="present"))||reconciliation.noteStates.some((n:any)=>n.state!==(approve?"after":"before")))throw Error("Transaction completed but current targets differ; inspect import history before retrying");
      const counts=reconciliation.counts;
      return (approve?"Applied and verified "+pack.writes.length+" note changes.":"Denial recorded; no engineering notes written.")+(counts?" "+(pack.kind==="ea-model"?"EA ledger targets: ":"Source rows: ")+counts.present+" matches, "+(counts.missing+counts.differs+counts.held)+" review, "+counts["by-rule"]+" by rule.":" No structured row evidence.")+" See Import history.";
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async checkSync(){if(!this.syncController){new obsidian.Notice("MDSE: "+this.syncStatus.detail,8000);return;}const s=await this.syncController.checkNow();new obsidian.Notice("MDSE Git: "+s.detail,8000);}
  async coordinateWorkspace<T>(operation:string,fn:()=>Promise<T>):Promise<T>{
    await this.verifyPersonalContext();
    if(this.personal?.uid&&operation==="flow-db-save")return fn();
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function"){if(await a.exists(".mdse-workspace.json")||await a.exists(".git")||await a.exists(".mdse/workspace-coordination.json")||await a.exists(".mdse/workspace-lease.json"))throw Error("Managed workspace requires desktop coordination");return fn();}
    const fs=require("fs"),path=require("path"),root=a.getBasePath(),port=this.directoryWritePort(root),coord=WB.workspaceCoordination(fs,path,root,port);
    if(operation==="flow-db-save")return coord.runLocalDraft("workbench-local",operation,fn);
    return coord.run("workbench-local",operation,async()=>{
      if(["save-canvas","canvas-edit","guide-write"].includes(operation)){
        const local=this.localLogRoot();
        await WB.assertWorkspaceJournalReady(fs,path,root,()=>require("child_process"),local);
        WB.assertApplicationWriteReady(fs,path,root,coord.managed(),port);if(local)WB.assertApplicationWriteReady(fs,path,local,false);
      }
      return fn();
    });
  }
  async withSyncTransaction<T>(fn:()=>Promise<T>):Promise<T>{
    const release=this.syncGate.tryAcquire("transaction");if(!release)throw Error("Git check in progress; no changes written. Retry when the check finishes.");
    try{return await this.coordinateWorkspace("engineering-transaction",fn);}finally{release();}
  }

  async withReadOnlyTransaction<T>(fn:()=>Promise<T>):Promise<T>{
    const release=this.syncGate.tryAcquire("transaction");if(!release)throw Error("Another operation is active; retry inspection");
    try{return await fn();}finally{release();}
  }

  async withEngineeringMutation<T>(fn:()=>Promise<T>):Promise<T>{
    return this.withSyncTransaction(async()=>{
      const a=this.app.vault.adapter;
      if(typeof a.getBasePath==="function")await WB.assertWorkspaceJournalReady(require("fs"),require("path"),a.getBasePath(),()=>require("child_process"),this.localLogRoot());
      return fn();
    });
  }
  async workspaceOverview(){
    const a=this.app.vault.adapter,vault=String(this.app.vault.getName?.()??"Current vault");
    let uid:string|null=null,inspectionError="",journal:any=null,lease:any={state:"review",detail:"Desktop workspace required",record:null},enrollment:any={state:"unknown",detail:"Desktop enrollment inspection unavailable"};
    try{uid=WB.workspaceVaultUid(await a.read(".vault.yaml"));}catch{/* identity unavailable */}
    if(typeof a.getBasePath==="function"){
      try{const fs=require("fs"),path=require("path"),root=a.getBasePath();const coord=WB.workspaceCoordination(fs,path,root);
        lease=await coord.diagnose();try{const record=await coord.store.read();if(record)lease={...lease,record};}catch(e){lease={...lease,state:"review",detail:lease.detail+"; lease inspection held: "+(e instanceof Error?e.message:String(e))};}
        const h=WB.inspectWorkspaceEnrollmentJournal(fs,path,root);enrollment={state:h.state,detail:h.detail};
      }catch(e){lease={state:"review",detail:e instanceof Error?e.message:String(e),record:null};}
      try{journal=await this.reviewWorkspaceHolds();}catch(e){inspectionError=e instanceof Error?e.message:String(e);}
    }else inspectionError="Desktop filesystem required for full workspace inspection.";
    const drafts=!this.flowDb||!this.localDbCheckpoint?{state:"unavailable",detail:"Local database unavailable; inspect retained checkpoints."}:this.localDbSaveError?{state:"save held",detail:this.localDbSaveError}:this.flowDb.dirty?{state:"unsaved",detail:"Local database changes are not yet persisted."}:{state:"no pending save",detail:"No unsaved local database change reported."};
    const versions=([["Workbench","mdse-workbench"],["Testbench","mdse-testbench"],["Bootstrap","mdse-bootstrap"]] as const).map(([name,id])=>({name,version:String(id==="mdse-workbench"?this.manifest?.version??"unknown":this.app.plugins?.manifests?.[id]?.version??"not observed")}));
    return {checkedAt:new Date().toISOString(),vault,uid,lease,enrollment,journal,inspectionError,drafts,git:{...this.syncStatus},versions};
  }
  async openWorkspaceManagement(section="overview",id?:string){
    await this.openPanel();const panel=this.app.workspace.getLeavesOfType(PANEL).find((l:any)=>typeof l.view?.showWorkspace==="function");
    if(!panel)throw Error("Workbench workspace management panel unavailable");panel.view.showWorkspace(section,id);
  }
  async reviewWorkspaceHolds(){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Desktop workspace required for journal review");
    return WB.inspectWorkspaceJournalHolds(require("fs"),require("path"),a.getBasePath(),()=>require("child_process"),this.localLogRoot());
  }

  /* ---- draw a line, get a relationship (D-0043) ---- */
  /** Changes the scratch canvas file; a line that is not found leaves it as it is. */
  /** The preview the person is looking at: the open canvas when it is one of ours, else the newest. */
  targetPreview() { const t = this.canvasTarget(); return (t && this.previews.get(t.path)) || (this.preview && this.app.vault.getAbstractFileByPath(this.preview.path) ? this.preview : null); }
  managedCanvasWorkspace():boolean{
    const a=this.app.vault.adapter;
    return typeof a.getBasePath==="function"&&WB.workspaceCoordination(require("fs"),require("path"),a.getBasePath()).managed();
  }
  assertSavedCanvasPath(rel:string){
    if(!WB.documentSafeRelative(rel)||!rel.toLowerCase().endsWith(".canvas")||WB.canvasScratchPath(rel)||rel.normalize("NFKC").toLowerCase().startsWith("_ops/"))throw Error("Unsafe or private saved canvas destination");
  }
  async assertScratchCanvas(rel:string,creating=false){
    if(!WB.documentSafeRelative(rel)||!WB.canvasScratchPath(rel)||(!creating&&!this.previews.has(rel)))throw Error("Preview belongs to another session; preserve it");
    const prefix=WB.PREVIEW_DIR+"/Workbench Preview "+this.previewSession+"-";
    if(!rel.startsWith(prefix)||!/^\d+\.canvas$/.test(rel.slice(prefix.length)))throw Error("Preview is not owned by this session");
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function"){
      if(await a.exists(".git")||await a.exists(".mdse-workspace.json")||await a.exists(".mdse/workspace-coordination.json"))throw Error("Managed scratch preview requires desktop inspection");
      return;
    }
    const fs=require("fs"),p=require("path"),root=fs.realpathSync(a.getBasePath()),writer=WB.desktopEvidenceWriter(fs,p,root);
    const coord=WB.workspaceCoordination(fs,p,root);
    if(coord.requiresCoordination()){
      // Scratch is not a governed write; require an existing, safe, ignored
      // destination in the actual Git working tree, even during a journal hold.
      const {runner}=this.makeGitRunner(),top=await runner.run(["--no-optional-locks","rev-parse","--show-toplevel"]);
      if(top.code!==0||!WB.sameGitDirectory(fs,top.stdout.trimEnd(),root))throw Error("Scratch preview requires the actual Git working-tree root");
      const ignored=await runner.run(["--no-optional-locks","check-ignore","--no-index","--",rel]),tracked=await runner.run(["--no-optional-locks","ls-files","--",rel]);
      if(ignored.code!==0||tracked.code!==0||tracked.stdout.length)throw Error("Scratch preview must be ignored and untracked");
      writer.checkDir(p.join(root,...WB.PREVIEW_DIR.split("/")));
    }
    // No native provider or directory flush is claimed for temporary previews.
    let at=root;
    for(const part of rel.split("/").slice(0,-1)){
      writer.checkDir(at);
      if(fs.readdirSync(at).some((n:string)=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Scratch folder alias");
      at=p.join(at,part);if(!fs.existsSync(at)){if(creating&&!coord.requiresCoordination())return;throw Error("Scratch folder unavailable");}
      writer.checkDir(at);
    }
    const name=rel.split("/").at(-1)!,file=p.join(at,name);
    if(fs.readdirSync(at).some((n:string)=>n!==name&&n.normalize("NFKC").toLowerCase()===name.normalize("NFKC").toLowerCase()))throw Error("Scratch file alias");
    try{const st=fs.lstatSync(file,{bigint:true});if(creating||!st.isFile()||st.isSymbolicLink()||st.nlink!==1n||st.ino===0n)throw Error("Scratch file occupied or unsafe");}
    catch(e:any){if(e?.code!=="ENOENT"||!creating)throw e;}
  }
  async editPreview(fn: (text: string) => string | null, path?: string): Promise<void> {
    const rel=path??this.preview?.path??"",f=this.app.vault.getAbstractFileByPath(rel);
    if(f){await this.assertScratchCanvas(rel);await this.app.vault.process(f,(t:string)=>fn(t)??t);}
  }
  /** The canvas file changed (Obsidian saves a moment after a line is drawn or a card is moved). Any line the Workbench did not draw is the person's. */
  previewChanged(path: string) {
    clearTimeout(this.drawTimer);
    this.drawTimer = setTimeout(async () => {
      const f = this.app.vault.getAbstractFileByPath(path), rec = this.previews.get(path);
      if (!f || !rec) return;
      let doc: any; try { doc = JSON.parse(await this.app.vault.read(f)); } catch { return; }
      for (const line of WB.cdDrawnLines(doc, rec.edgeIds)) {
        if (this.drawBusy.has(line.id)) continue;
        this.drawBusy.add(line.id);
        this.drawQueue = this.drawQueue.then(() => this.relateDrawnLine(line, path)).catch(() => {}).finally(() => { this.drawBusy.delete(line.id); });
      }
    }, 700);
  }
  async relateDrawnLine(line: { id: string; from: string | null; to: string | null }, path: string): Promise<void> {
    const drop = () => this.editPreview((t) => WB.cdDropLine(t, line.id), path).catch(() => {});
    const edgeIds = this.previews.get(path)?.edgeIds;
    try {
      await this.ensureIndex();
      if (!line.from || !line.to) { new obsidian.Notice("MDSE: a relationship joins two notes. This line has a card that is not a note in the vault, so it was removed.", 8000); await drop(); return; }
      const why = WB.cdWhyNot(this.ix, this.files, line.from, line.to);
      if (why) { new obsidian.Notice("MDSE: " + why, 10000); await drop(); return; }
      const picked: { plan: any; label: string } | null = await new Promise((resolve) => new RelateModal(this.app, this, { from: line.from!, to: line.to! }, resolve).open());
      if (!picked) { await drop(); return; }
      const res = await this.applyPlan(picked.plan);
      edgeIds?.add(line.id);
      await this.editPreview((t) => WB.cdLabelLine(t, line.id, picked.label), path);
      const frag = document.createDocumentFragment(), btn = document.createElement("button");
      btn.textContent = "Undo"; btn.style.marginLeft = "0.5em";
      btn.onclick = async () => { try { new obsidian.Notice("MDSE: " + (await res.undo())); edgeIds?.delete(line.id); await drop(); } catch (e: any) { new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000); } };
      frag.append("MDSE: " + res.message + " ", btn);
      new obsidian.Notice(frag, 15000);
    } catch (e: any) { new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000); await drop(); }
  }
  /** Opens the Edit lens in the right panel on one relationship (from a main-window table or a canvas line). */
  async editRelationship(ref: unknown): Promise<void> {
    await this.openPanel(); await this.ensureIndex();
    this.apps.forEach((a: any) => a.editRelationship?.(ref));
  }
  /** Relationship refs for the lines selected on the open canvas (Obsidian's canvas keeps its selection on view.canvas). */
  canvasSelectionRefs(): any[] {
    const view = this.app.workspace.getActiveViewOfType?.(obsidian.ItemView) ?? this.app.workspace.activeLeaf?.view;
    const sel = view?.getViewType?.() === "canvas" ? view.canvas?.selection : null;
    const out: any[] = [];
    if (sel) for (const it of sel) { const r = it?.id ? WB.edgeRefOfId(String(it.id)) : null; if (r) out.push(r); }
    return out;
  }
  personal:any=null;
  async loadPersonalContext(){
    const a=this.app.vault.adapter;
    const marker=await a.exists(".vault.yaml")?await a.read(".vault.yaml"):null;
    const uid=WB.personalProfileUid(marker);
    if(!uid)return {uid:null,author:WB.edAuthor(marker??""),state:null};
    if(typeof a.getBasePath!=="function")throw Error("SharePoint identity requires desktop Obsidian");
    const path=require("path"),os=require("os"),base=(globalThis as any).process.env.LOCALAPPDATA||path.join(os.homedir(),".local","share");
    return WB.readPersonalDesktop(a,require("fs"),path,base);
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
    if(this.personal&&live.uid&&!live.author)throw Error("No registered SharePoint author is selected on this PC. Press Ctrl+P, run 'Select my registered SharePoint author', then restart Obsidian. Nothing was written.");
    if(!this.personal||live.uid!==this.personal.uid||live.uid&&live.author!==this.author)throw Error("SharePoint identity changed since Obsidian started, or could not be read. Restart Obsidian; if this repeats, review the vault's SharePoint setup. Nothing was written.");
  }
  private settingsSession:any=null;
  private settingsFile="";
  async readPersonalSettings(file:string){
    if(this.settingsSession)throw Error("Personal settings already loaded");
    const expectedFile="workbench-settings.json";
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
    this.settingsSession=await WB.personalSettingsSession({read,write,verifyContext:()=>this.verifyPersonalContext()});
    this.settingsFile=file;
    return this.settingsSession.initial;
  }
  async writePersonalSettings(file:string,value:any){
    try{
      if(!this.settingsSession||file!==this.settingsFile)throw Error("Personal settings not initialized");
      await this.settingsSession.save(value);
    }catch(e){new obsidian.Notice("MDSE: personal settings not saved. "+(e instanceof Error?e.message:String(e)),15000);throw e;}
  }
  async saveSettings() { if(this.personal?.uid)this.settings.dbOwner=this.author;await this.writePersonalSettings("workbench-settings.json",this.settings); }

  /* ---- the one shared index ---- */
  /** A view that opens after the index exists is handed it at once (it used to wait for the next rebuild and sat on "Reading notes…"); a failed read shows the reason instead of waiting for ever. */
  async attachIndex(app_: any): Promise<void> {
    const initial=this.ix;if(initial)app_.setIndex(initial);
    try { await this.ensureIndex(); } catch (e: any) { app_.setIndex(null, "Could not read the vault: " + String(e?.message ?? e)); return; }
    if (this.ix&&this.ix!==initial) app_.setIndex(this.ix);
    this.syncSelection();
  }
  ensureIndex(): Promise<void> {
    if (this.ix) return Promise.resolve();
    if (!this.building) {
      this.building = (async () => {
        const say = (m: string) => this.apps.forEach((a: any) => a.setIndex(null, m));
        this.files = await readVault(this.app, (d, t) => say(`Reading notes… ${d}/${t}`));
        if(!this.personal?.uid){try { this.author = WB.edAuthor(await this.app.vault.adapter.read(".vault.yaml")); } catch { this.author = ""; }}
        await this.rebuild();
      })().finally(() => { this.building = null; });
    }
    return this.building;
  }
  indexMetrics:any=null;
  indexRebuilder:any=WB.createIndexRebuilder(()=>this.files,()=>({classes:CLASSES,parserReport:this.files.get(PARSER_REPORT)??"",yieldEvery:300,yieldFn:tick}),(ix:any,metrics:any)=>{
    this.ix=ix;this.indexMetrics=metrics;
    this.reindexFlows();this.apps.forEach((a:any)=>a.setIndex(this.ix));this.syncSelection();
  });
  async rebuild(){
    this.rebuilding=true;
    try{await this.indexRebuilder.rebuild();}
    finally{this.rebuilding=this.indexRebuilder.busy();}
  }
  /* Shared review observations: explicit publication only; never publish local drafts. */
  sharedSql:Promise<any>|null=null;
  sharedDbEngine(){return this.sharedSql??(this.sharedSql=initSqlJs({wasmBinary:WB.base64Bytes(SQLJS_WASM_B64)}).catch((e:any)=>{this.sharedSql=null;throw e;}));}
  async sharedDbQuery(){
    const SQL=await this.sharedDbEngine(), a=this.app.vault.adapter, folder=WB.USER_DB_ROOT+"/review-observation", sources:any[]=[], issues:string[]=[];
    if(await a.exists(folder)){
      const listing=await a.list(folder);
      for(const path of listing.files.filter((p:string)=>p.endsWith(".db"))){try{sources.push({path,bytes:new Uint8Array(await a.readBinary(path))});}catch(e:any){issues.push(path+": "+String(e?.message??e));}}
    }
    const q=WB.userDbQuery(SQL,"review-observation",sources);q.issues.push(...issues);return q;
  }
  /* WKB-084: change resolution over import records (D-0193, D-0194, D-0195, D-0198, D-0199). */
  async loadChangeItems(){
    const a=this.app.vault.adapter,root="_ops/ImportReceipts",receipts:Array<{path:string;text:string}>=[];
    if(await a.exists(root)){const v=await a.list(root);for(const p of v.files)if(/\/IMP-[0-9]{6}-[0-9]{6}-[a-z][a-z-]{2,39}\.json$/.test(p))receipts.push({path:p,text:await a.read(p)});}
    const paths=new Set<string>();for(const r of receipts){try{for(const e of JSON.parse(r.text).entries??[])if(e?.action==="review"&&typeof e.path==="string")paths.add(e.path);}catch{/* reported by loadChangeItems */}}
    const notes=new Map<string,string>();for(const p of paths){const f=this.app.vault.getAbstractFileByPath(p);if(f)notes.set(p,await this.app.vault.read(f));}
    let resolutions:any[]=[];try{resolutions=(await this.sharedDbQuery()).rows;}catch{resolutions=[];}
    return WB.loadChangeItems(receipts,notes,resolutions);
  }
  async resolveChangeItem(item:any,choice:string,value:string|null,comment:string){
    WB.userDbOwner(this.settings.dbOwner);   // the resolver is identified before anything is written
    const f=this.app.vault.getAbstractFileByPath(item.path);if(!f)throw Error("Note not found: "+item.path);
    const before=await this.app.vault.read(f),after=WB.planResolution(before,item,choice,value??undefined);
    await this.applyPlan({summary:"Change resolution: "+item.field+" ("+choice+") from "+item.importId,writes:[{path:item.path,before,after}],problems:[]});
    const uid=/^uid:\s*(\S+)/m.exec(after)?.[1]??item.uid??item.path;
    await this.publishReviewObservation(item.path,uid,JSON.stringify(WB.resolutionRecord(item,choice,value,comment)));
    return "Resolved "+item.field+" on "+item.path.split("/").pop()+" ("+choice+").";
  }
  async publishReviewObservation(path:string,uid:string,text:string){
    const owner=WB.userDbOwner(this.settings.dbOwner), SQL=await this.sharedDbEngine(), a=this.app.vault.adapter;
    const execute=async()=>{
      const id="TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
      const local=this.localLogRoot();
      const read=async(p:string):Promise<Uint8Array|null>=>WB.readWithLocalLogs(require("fs"),require("path"),local,p,async(rel:string)=>(await a.exists(rel))?new Uint8Array(await a.readBinary(rel)):null,(b:Uint8Array)=>b);
      const equal=(x:Uint8Array,y:Uint8Array)=>x.length===y.length&&x.every((v,i)=>v===y[i]);
      const evidence=await this.managedTransactionEvidence();
      const target=evidence&&!(evidence as any).localOnly?WB.desktopEvidenceWriter(require("fs"),require("path"),a.getBasePath(),this.directoryWritePort(a.getBasePath())):null;
      const retain=async(p:string,b:Uint8Array)=>{
        if(evidence){evidence.create(p,b);return;}
        await ensureFolder(this.app,p.slice(0,p.lastIndexOf("/")));
        if(await a.exists(p))throw Error("Recovery path exists: "+p);
        await a.writeBinary(p,new Uint8Array(b).buffer);
        const got=await read(p);if(!got||!equal(got,b))throw Error("Recovery readback failed: "+p);
      };
      const compareWrite=async(p:string,e:Uint8Array|null,n:Uint8Array)=>{
        if(target){
          if(p!==WB.userDbPath("review-observation",owner))throw Error("Shared database destination differs from owner shard");
          const fs=require("fs"),nodePath=require("path"),parts=p.split("/"),name=parts.pop()!;let parent=target.root;
          target.verifyTarget(p,e);
          for(const part of parts)parent=target.ensureChild(parent,part);
          const dest=nodePath.join(parent,name);
          if(e===null){await target.createExclusive(dest,n);return;}
          // Existing primary stays intact until a sibling replacement is
          // independently verified; uncertain staging is never deleted.
          const tmp=p+".mdse-pending-"+id+".tmp",tmpFile=nodePath.join(target.root,...tmp.split("/"));
          const {runner,root}=this.makeGitRunner();
          const top=await runner.run(["--no-optional-locks","rev-parse","--show-toplevel"]);
          const ignored=await runner.run(["--no-optional-locks","check-ignore","--no-index","--",tmp]),tracked=await runner.run(["--no-optional-locks","ls-files","--",tmp]);
          if(top.code!==0||!WB.sameGitDirectory(fs,top.stdout.trimEnd(),root)||root!==target.root||ignored.code!==0||tracked.code!==0||tracked.stdout.length)throw Error("Shard staging must be ignored and untracked in the actual vault root");
          await target.createExclusive(tmpFile,n);target.verifyTarget(tmp,n);
          target.verifyTarget(p,e);
          fs.renameSync(tmpFile,dest);
          target.verifyTarget(p,n);
          target.verifyTarget(tmp,null);
          return;
        }
        await ensureFolder(this.app,p.slice(0,p.lastIndexOf("/")));
        const got=await read(p);
        if(e===null?got!==null:got===null||!equal(got,e))throw Error("Database changed since read: "+p);
        await a.writeBinary(p,new Uint8Array(n).buffer);
      };
      const at=new Date().toISOString();
      await WB.userDbAppendTransaction(SQL,{read,retain,record:async(p:string,value:unknown)=>retain(p,new TextEncoder().encode(JSON.stringify(value,null,2))),compareWrite,verifyTarget:target?(p:string,b:Uint8Array|null)=>target.verifyTarget(p,b):undefined},"review-observation",owner,{id,actor:owner,context:"Publish review observation",capability:target?"Managed retained shard images; verified staging and independent target file/directory flush; no cross-host CAS":"Legacy readback-only evidence; no durability guarantee",at},{id,targetUid:uid,notePath:path,text,at,author:owner});
    };
    const guarded=()=>this.withEngineeringMutation(execute);const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});await run;
  }
  /* ---- D-0170: this computer's flow database, .mdse/workbench.db (never committed; rebuilt from _ops/Flows) ---- */
  localDbCheckpoint:any=null;
  localDbSaveError="";
  async loadFlowDb() {
    try {
      const SQL=await initSqlJs({wasmBinary:WB.base64Bytes(SQLJS_WASM_B64)}),a=this.personalAdapter(),p=WB.WB_DB_PATH,recovery=WB.localDbRecoveryRoot(p);
      const disk=!this.personal?.uid&&typeof a.getBasePath==="function"?WB.localDbDesktopHost(require("fs"),require("path"),a.getBasePath(),p):null;
      const read=async(rel:string):Promise<Uint8Array|null>=>disk?disk.read(rel):(await a.exists(rel))?new Uint8Array(await a.readBinary(rel)):null;
      const bytes=await read(p);
      if(bytes===null&&await a.exists(recovery))throw Error("Primary database missing with retained checkpoints; explicit recovery required");
      this.flowDb=WB.openWorkbenchDb(SQL,bytes);
      const write=async(rel:string,b:Uint8Array)=>{const dir=rel.slice(0,rel.lastIndexOf("/"));let current="";for(const part of dir.split("/")){current=current?current+"/"+part:part;if(!await a.exists(current))await a.mkdir(current);}await a.writeBinary(rel,new Uint8Array(b).buffer);};
      this.localDbCheckpoint= WB.localDbSnapshots(disk??{read,write,retain:async(rel:string,b:Uint8Array)=>{if(await a.exists(rel))throw Error("Local checkpoint appeared; review");await write(rel,b);}},p,bytes,this.flowDb.keptState());
      this.reindexFlows();
    } catch(e) {
      this.flowDb=null;this.localDbCheckpoint=null;
      const detail=e instanceof Error?e.message:String(e);
      new obsidian.Notice("MDSE Workbench: local database unavailable. Original files retained; unsaved draft persistence is unavailable. "+detail,15000);
      console.error("MDSE Workbench local database held",e);
    }
  }
  /** Rebuild the flow index from _ops/Flows (a no-op when no record changed) and save the file only if it changed. */
  reindexFlows() { if (!this.flowDb || !this.ix) return; try { WB.rebuildFlowIndex(this.flowDb, this.files); if (this.flowDb.dirty) this.saveFlowDbLater(); } catch (e) { console.error(e); } }
  saveFlowDbLater(ms = 1500) { clearTimeout(this.flowDbTimer); this.flowDbTimer = setTimeout(() => { this.saveFlowDb().catch((e: unknown) => console.error(e)); }, ms); }
  async saveFlowDb() {
    const db = this.flowDb; if (!db || !db.dirty) return;
    // ADP-004: the database counts as saved only after the write succeeds; saves run one at a time
    if(!this.localDbCheckpoint)throw Error("Local database checkpoint unavailable");
    try{
      await WB.saveDbFile(db,async(b:Uint8Array)=>{
        const kept=db.keptState();
        return this.coordinateWorkspace("flow-db-save",()=>this.localDbCheckpoint.save(b,kept));
      });
      this.localDbSaveError="";
    }catch(e){
      const detail=e instanceof Error?e.message:String(e);
      if(this.localDbSaveError!==detail){this.localDbSaveError=detail;new obsidian.Notice("MDSE Workbench: unsaved local database changes; original/checkpoint files preserved. "+detail,15000);}
      throw e;
    }
  }
  /** D-0171: write the flow's guide note if it is missing or an out-of-date generated copy, then open it in its own tab. */
  async openFlowGuide(def: any, heading?: string) {
    const path = WB.guidePath(def), wanted = WB.renderGuide(def), f = this.app.vault.getAbstractFileByPath(path);
    const cur = f ? await this.app.vault.read(f) : undefined;
    if (WB.guideNeedsWrite(cur, wanted)) await this.coordinateWorkspace("guide-write",async()=>{
      const latest=this.app.vault.getAbstractFileByPath(path),now=latest?await this.app.vault.read(latest):undefined;
      if(!WB.guideNeedsWrite(now,wanted))return;
      const a=this.app.vault.adapter;
      if(typeof a.getBasePath==="function"&&WB.workspaceCoordination(require("fs"),require("path"),a.getBasePath()).managed()){
        if(!this.author)throw Error("Register an author code before generating a shared guide");
        await this.runNoteTransaction("Generate flow guide "+def.id,[{path,before:now??null,after:wanted}]);return;
      }
      if(latest)await this.app.vault.process(latest,(text:string)=>{if(text!==now)throw Error("Guide changed during review");return wanted;});
      else { await ensureFolder(this.app,path.slice(0,path.lastIndexOf("/"))); await this.app.vault.create(path,wanted); }
    });
    await this.app.workspace.openLinkText(path + (heading ? "#" + heading : ""), "", "tab");
  }
  /* ---- D-0173: external files ---- */
  extCache = new Map<string, { path: string; entries: any[]; capped: boolean }>();
  /** The files below a root, read once per session (or again when asked). */
  /** The file a block refers to, from this computer's cache or its folder (WKB-086). */
  async extViewFor(ref: any) {
    if (!nodeFs()) throw Error("External files are shown in the desktop app only.");
    return this.extView(ref);
  }
  /** WKB-088: open the file in its own tab at a page. */
  async openExtFullView(ref: any, page = 1) {
    const leaf = this.app.workspace.getLeaf?.("tab") ?? this.app.workspace.getLeaf?.(true);
    await leaf.setViewState({ type: EXT_VIEW, active: true, state: { ref, page } });
    this.app.workspace.revealLeaf?.(leaf);
  }
  /** WKB-088: read a PDF's comments and markups and write them into the note under its block (preview, Apply, Undo). */
  async copyExtComments(notePath: string, ref: any, bytes: Uint8Array) {
    const pdfjs = await obsidian.loadPdfJs(), doc = await pdfjs.getDocument({ data: bytes.slice() }).promise, pages: any[] = [];
    try { for (let i = 1; i <= doc.numPages; i++) pages.push({ page: i, annots: await (await doc.getPage(i)).getAnnotations() }); } finally { doc.destroy?.(); }
    await this.noteText(notePath);
    const plan = WB.planCommentSection(this.files, notePath, ref, WB.pdfCommentsOf(pages), new Date().toISOString().slice(0, 19));
    if (plan.problems.length) throw Error(plan.problems[0]);
    if (!plan.writes.length) return "The note already has these comments.";
    const r = await this.applyPlan(plan); undoNotice(r.message, r.undo); return r.message;
  }
  /* ---- WKB-086: the file cache on this computer, keyed by SHA-256 ---- */
  fileCacheIdx: any = null; fileCacheTimer: any = null;
  fileCacheDir(): string { return require("path").join(mdseLocalDir(), "files"); }
  async fileCacheIndex(): Promise<any> {
    if (!this.fileCacheIdx) { const j = await readLocalJson(require("path").join(this.fileCacheDir(), "index.json")); this.fileCacheIdx = j && typeof j === "object" && !Array.isArray(j) ? j : {}; }
    return this.fileCacheIdx;
  }
  fileCacheSave(): void {
    clearTimeout(this.fileCacheTimer);
    this.fileCacheTimer = setTimeout(() => { writeLocalJson(require("path").join(this.fileCacheDir(), "index.json"), this.fileCacheIdx).catch(() => undefined); }, 1500);
  }
  fileCachePath(sha: string): string { return require("path").join(this.fileCacheDir(), sha.slice(0, 2), sha); }
  async fileCacheGet(sha: string): Promise<Uint8Array | null> {
    const idx = await this.fileCacheIndex(); if (!idx[sha]) return null;
    try {
      const b = new Uint8Array(await require("fs").promises.readFile(this.fileCachePath(sha)));
      if (require("crypto").createHash("sha256").update(b).digest("hex") !== sha) throw Error("damaged");
      idx[sha].lastUsed = new Date().toISOString(); this.fileCacheSave(); return b;
    } catch { delete idx[sha]; this.fileCacheSave(); return null; }
  }
  async fileCachePut(sha: string, bytes: Uint8Array, checkedAt: string): Promise<void> {
    if (require("crypto").createHash("sha256").update(bytes).digest("hex") !== sha) return;
    const fsp = require("fs").promises, path = require("path"), file = this.fileCachePath(sha), idx = await this.fileCacheIndex();
    try {
      await fsp.mkdir(path.dirname(file), { recursive: true });
      const tmp = file + "." + (globalThis as any).process.pid + ".tmp"; await fsp.writeFile(tmp, bytes); await fsp.rename(tmp, file);
      idx[sha] = { bytes: bytes.length, lastUsed: new Date().toISOString(), checkedAt };
      for (const old of WB.extCacheEvict(idx, Math.max(0.1, Number(this.settings.extCacheGb) || 2) * 1024 ** 3, [sha])) { delete idx[old]; await fsp.rm(this.fileCachePath(old), { force: true }).catch(() => undefined); }
      this.fileCacheSave();
    } catch { /* the cache is a convenience; the folder stays the source */ }
  }
  async fileCacheClear(): Promise<void> { await require("fs").promises.rm(this.fileCacheDir(), { recursive: true, force: true }); this.fileCacheIdx = {}; }
  /** Only verified bytes at the configured source may be displayed as engineering evidence. */
  async checkExternal(ref:any){
    const path=this.extRootOf(ref)?.path;
    if(!path)return WB.verifyPortableDocument(ref,null);
    try{
      const host=this.redlineFileHost(path),result=await WB.verifyPortableDocument(ref,host);
      if(this.extRootOf(ref)?.path!==path)return {state:"held",reason:"Local mapping changed during verification",bytes:null};
      return result;
    }catch{return {state:"held",reason:"Mapped source unavailable or unsafe; check connection and access",bytes:null};}
  }
  async extView(ref:any){
    const v=await this.checkExternal(ref);
    return {...v,state:v.state==="verified"?"ok":v.state,checkedAt:new Date().toISOString()};
  }
  async auditExternalDocuments(){
    if(!nodeFs())throw Error("Document verification requires desktop Obsidian.");
    const files=await readVault(this.app,undefined,true),rows=WB.registeredDocumentRefs(files);
    const modal=new obsidian.Modal(this.app);modal.titleEl.setText("Verify shared document references");
    const el=modal.contentEl,status=el.createEl("p"),details=el.createDiv();
    el.createEl("p",{text:"Read-only check of recorded root, relative file and SHA-256 on this computer. No local paths or document bytes are published."});
    const root=el.createEl("select");root.createEl("option",{value:"",text:"All roots"});for(const id of [...new Set(rows.map((r:any)=>r.ref.root))])root.createEl("option",{value:String(id),text:String(id)});
    const button=el.createEl("button",{text:"Verify selected roots"});let cancelled=false;modal.onClose=()=>{cancelled=true;};
    status.setText(rows.length+" distinct recorded document identities");
    button.onclick=async()=>{
      button.disabled=true;root.disabled=true;details.empty();
      const selected=rows.filter((r:any)=>!root.value||r.ref.root===root.value),counts:Record<string,number>={};let done=0;
      for(const {ref,notes} of selected){if(cancelled)return;const check=await this.checkExternal(ref);counts[check.state]=(counts[check.state]??0)+1;done++;
        if(check.state!=="verified")details.createEl("p",{text:ref.root+": "+ref.file+" — "+check.state+": "+check.reason+" ("+notes.length+" note(s))"});
        status.setText(done+"/"+selected.length+" checked · "+Object.entries(counts).map(([k,n])=>k+": "+n).join(" · "));
        if(done%10===0)await new Promise(r=>setTimeout(r,0));
      }
      if(!selected.length)status.setText("No registered references in this selection.");
      button.disabled=false;root.disabled=false;
    };
    modal.open();
  }
  async extEntries(root: any, force: boolean, onProgress: (n: number) => void): Promise<{ entries: any[]; capped?: boolean; error?: string }> {
    const hit = this.extCache.get(root.name);
    if (hit && hit.path === root.path && !force) return hit;
    try { const st = require("fs").statSync(root.path); if (!st.isDirectory()) return { entries: [], error: "not a folder" }; } catch { return { entries: [], error: `cannot read ${root.path} (not connected?)` }; }
    const got = await scanExtRoot(root.name, root.path, force, onProgress), entry = { path: root.path, ...got };
    this.extCache.set(root.name, entry); return entry;
  }
  /** The note's text in the plugin's file map, read from the vault when the map does not have it yet. */

  /** One inventory per session: vault attachments plus cached configured external roots. */
  async documentInventory(force: boolean, progress: (s: string) => void): Promise<{ entries: any[]; warnings: string[] }> {
    if (!nodeFs()) throw new Error("Document linking requires desktop Obsidian.");
    const entries: any[] = [], warnings: string[] = [], seen = new Set<string>();
    for (const file of this.app.vault.getFiles()) {
      if (file.extension === "md" || !/\.(pdf|png|jpe?g|tiff?|docx?|xlsx?|csv|txt|html?)$/i.test(file.path)) continue;
      const key = "vault:" + file.path.toLowerCase();
      if (!seen.has(key)) { entries.push({ root: "vault", file: file.path, size: file.stat?.size ?? 0, mtime: file.stat?.mtime ?? 0 }); seen.add(key); }
    }
    for (const root of this.settings.extRoots.filter((r: any) => r.path && WB.portableDocumentRootAllowed(r.name))) {
      progress("Indexing " + root.name + "…");
      const found = await this.extEntries(root, force, (n: number) => progress("Indexing " + root.name + ": " + n.toLocaleString()));
      if (found.error) { warnings.push(root.name + ": " + found.error); continue; }
      if (found.capped) warnings.push(root.name + ": capped at 200,000 files");
      for (const e of found.entries) {
        const key = e.root.toLowerCase() + ":" + e.file.toLowerCase();
        if (!seen.has(key)) { entries.push(e); seen.add(key); }
      }
    }
    return { entries, warnings };
  }
  /** Match all notes, one part note or just existing parts explicitly referenced by an ECO. */
  async documentLinkCandidates(mode: "vault" | "part" | "eco", current: string, force: boolean, progress: (s: string) => void): Promise<any> {
    await this.ensureIndex();
    const targets = new Map<string, any>();
    for (const [path, note] of this.files) {
      if (!path.endsWith(".md") || !note.startsWith("---")) continue;
      const meta = WB.extTargetOf(path, note);
      if (!meta.pn || !/^[\w-]+$/.test(meta.pn)) continue;
      if (!WB.collectionConcretePart(this.ix?.notes.get(path))&&!/(?:^|\n)(?:type|class|kind):\s*["']?(?:Part|PartRevision|PartDefinition|BOMPart|PartNumber)\b/im.test(note) &&
          !/(?:^|\/)Parts?\//i.test(path)) continue;
      targets.set(path, meta);
    }
    let selected = [...targets.entries()];
    if (mode === "part") {
      const meta = targets.get(current);
      if (!meta) throw new Error("Open a part or part-revision note first.");
      selected = [[current, meta]];
    } else if (mode === "eco") {
      const body = await this.noteText(current);
      if (!body) throw new Error("Open an ECO note first.");
      const lower = body.toLowerCase();
      selected = selected.filter(([path, meta]) => {
        const base = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "").toLowerCase();
        if (lower.includes("[[" + path.toLowerCase()) || lower.includes("[[" + base)) return true;
        const pn = meta.pn.toLowerCase();
        if (pn.length < 5) return false;
        let from = 0, pos = -1;
        while ((pos = lower.indexOf(pn, from)) !== -1) {
          const before = pos ? (lower[pos - 1] ?? "") : "", after = lower[pos + pn.length] ?? "";
          if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) {
            if (!meta.rev) return true;
            const tail = lower.slice(pos + pn.length).trimStart();
            if (tail.toUpperCase().startsWith(meta.rev.toUpperCase()) && !/[a-z0-9]/.test(tail[meta.rev.length] ?? "")) return true;
          }
          from = pos + pn.length;
        }
        return false;
      });
      if (!selected.length) throw new Error("No part notes referenced by the ECO. Add part links or explicit part numbers.");
    }
    progress("Reading documents for " + selected.length + " parts…");
    const inventory = await this.documentInventory(force, progress);
    // Prefix-bucket the filename inventory: avoid quadratic vault-wide note/file matching.
    const byPrefix = new Map<string, any[]>();
    for (const e of inventory.entries) {
      const base = e.file.slice(e.file.lastIndexOf("/") + 1).toLowerCase();
      const key = base.slice(0, 5);
      if (!byPrefix.has(key)) byPrefix.set(key, []);
      byPrefix.get(key)!.push(e);
    }
    const additions: any[] = []; let skipped=0;
    for (const [path, target] of selected) {
      const matches: any[] = [], seen = new Set<string>();
      const existing = WB.extRefsOf(this.files.get(path) ?? "");
      for (const pn of [target.pn, ...target.manufacturerPn]) {
        for (const e of byPrefix.get(pn.toLowerCase().slice(0, 5)) ?? []) {
          const fileName = e.file.slice(e.file.lastIndexOf("/") + 1);
          const rootKind = e.root === "vault" ? "vault" : this.settings.extRoots.find((r: any) => r.name === e.root)?.kind;
          const kind = rootKind === "vault" ? (/\.(docx?|xlsx?|csv|txt|html?)$/i.test(fileName) || /(?:datasheet|specification|manual|report|instructions)/i.test(fileName) ? "document" : "drawing") : rootKind;
          if (!kind || !WB.EXT_FILE_TYPES[kind]?.test(fileName)) continue;
          const match = WB.matchDocumentToPart(fileName, target);
          if (!match.matched) continue;
          if (kind==="drawing" && WB.isRedlineName(fileName)) { skipped++; continue; }
          const id = kind + ":" + e.root + ":" + e.file;
          if (seen.has(id) || existing.some((x: any) => x.ref.kind === kind && x.ref.root === e.root && x.ref.file === e.file)) continue;
          seen.add(id); matches.push({ ...e, kind, rev: match.revision });
        }
      }
      if (matches.length) additions.push({ path, entries: matches });
    }
    return { additions, files: inventory.entries.length, warnings: inventory.warnings, skipped };
  }

  async noteText(path: string): Promise<string | undefined> {
    if (!this.files.has(path)) { const f = this.app.vault.getAbstractFileByPath(path); if (f) this.files.set(path, await this.app.vault.read(f)); }
    return this.files.get(path);
  }
  managedDocumentService(reviewOnly=false){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Managed desktop vault required");
    const fs=require("fs"),p=require("path"),root=fs.realpathSync(a.getBasePath());
    if(!reviewOnly&&!WB.workspaceCoordination(fs,p,root).managed())throw Error("Managed workspace required");
    const policy=WB.parseCollaborationPolicy(this.settings.syncRoots,this.settings.syncExtensions);
    if(!policy)throw Error("Configure explicit publication scope for the note and document folder");
    const journal=".mdse/document-operations";
    const resolve=async(rel:string,createParents=false,writer?:ReturnType<typeof WB.desktopEvidenceWriter>)=>{
      const parts=rel.split("/");let at=root;
      if(parts.some(x=>!x||x==="."||x===".."||x.includes("\\")||/[\x00-\x1f]/.test(x)))throw Error("Unsafe document path");
      for(const [i,part] of parts.entries()){
        const names:string[]=await fs.promises.readdir(at);
        if(names.some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Case or Unicode alias: "+rel);
        const parent=at;at=p.join(at,part);
        try{const st=await fs.promises.lstat(at);if(st.isSymbolicLink()||(i<parts.length-1&&!st.isDirectory()))throw Error("Unsafe document path");}
        catch(e:any){if(e?.code!=="ENOENT")throw e;if(i===parts.length-1)return at;if(!createParents)return null;if(!writer)throw Error("Desktop evidence writer required for parent creation");writer.ensureChild(parent,part);}
      }
      return at;
    };
    const read=async(rel:string):Promise<Uint8Array|null>=>{
      const path=await resolve(rel);if(path===null)return null;
      let before:any;
      try{before=await fs.promises.lstat(path,{bigint:true});}catch(e:any){if(e?.code==="ENOENT")return null;throw e;}
      const safe=(s:any)=>s.isFile()&&!s.isSymbolicLink()&&s.ino!==0n&&s.nlink===1n&&s.size<=BigInt(WB.MANAGED_DOCUMENT_LIMIT);
      const same=(a:any,b:any)=>safe(a)&&safe(b)&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
      if(!safe(before))throw Error("Unsafe or oversized document");
      const fd=await fs.promises.open(path,"r");
      try{
        const opened=await fd.stat({bigint:true});if(!same(before,opened))throw Error("Document changed before read");
        const bytes=new Uint8Array(await fd.readFile()),after=await fd.stat({bigint:true}),live=await fs.promises.lstat(path,{bigint:true});
        if(!same(opened,after)||!same(after,live)||BigInt(bytes.length)!==after.size)throw Error("Document changed during read");
        return bytes;
      }finally{await fd.close();}
    };
    const exclusive=async(rel:string,bytes:Uint8Array)=>{
      if(reviewOnly)throw Error("Read-only document inspection");
      const writer=WB.desktopEvidenceWriter(fs,p,root,this.directoryWritePort(root));
      writer.flush(root);
      const path=await resolve(rel,true,writer);if(!path)throw Error("Cannot resolve destination");
      await writer.createExclusive(path,bytes);
    };
    const writeJournal=async(id:string,suffix:string,value:any)=>{
      const {runner}=this.makeGitRunner(),rel=journal+"/"+id+"."+suffix+".json";
      const ignored=await runner.run(["--no-optional-locks","check-ignore","--no-index","--",rel]),tracked=await runner.run(["--no-optional-locks","ls-files","--",journal]);
      if(ignored.code!==0||tracked.code!==0||tracked.stdout.length)throw Error("Document journal must be ignored and untracked");
      const bytes=new TextEncoder().encode(JSON.stringify(value));if(bytes.length>WB.MANAGED_DOCUMENT_LIMIT)throw Error("Document evidence too large");
      await exclusive(rel,bytes);const actual=await read(rel);if(!actual||actual.length!==bytes.length||!actual.every((v,i)=>v===bytes[i]))throw Error("Document evidence readback failed");
    };
    const host={
      note:async(rel:string)=>{const path=await resolve(rel);if(!path)return null;const file=this.app.vault.getAbstractFileByPath(rel);return file?.extension==="md"?await this.app.vault.read(file):null;},
      bucket:async(hash:string)=>{const rel=WB.MANAGED_DOCUMENT_ROOT+"/"+hash,path=await resolve(rel);if(!path)return [];try{const st=await fs.promises.lstat(path);if(!st.isDirectory()||st.isSymbolicLink())throw Error("Unsafe document bucket");const names:string[]=await fs.promises.readdir(path);return names.map(n=>rel+"/"+n);}catch(e:any){if(e?.code==="ENOENT")return [];throw e;}},
      read,create:async(rel:string,bytes:Uint8Array,txId?:string)=>{
        if(reviewOnly)throw Error("Read-only document inspection");
        // Shared binary retention for new managed copies and reviewed EA
        // attachments. The outer document/import record retains association
        // context; this transaction protects publication of the actual bytes.
        if(!WB.publicationPathAllowed(rel,policy))throw Error("Binary destination outside configured scope");
        const evidence=await this.managedTransactionEvidence();
        if(!evidence||(evidence as any).localOnly)throw Error("Managed desktop evidence required");
        const actor=this.settings.dbOwner;
        if(!/^[A-Za-z0-9_-]{3,80}$/.test(actor))throw Error("Explicit document actor required");
        const id=txId??("TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join(""));
        await WB.retainedBinaryCreate({
          read,create:exclusive,
          retain:async(path:string,data:Uint8Array)=>evidence.create(path,data),
          record:async(path:string,value:unknown)=>evidence.create(path,new TextEncoder().encode(JSON.stringify(value)))
        },{id,actor,context:"Managed binary copy: "+rel,capability:"Managed retained binary evidence; native exclusive creation and directory flush; no cross-host CAS",at:new Date().toISOString()},rel,bytes);
      },
      intent:async(id:string,plan:any)=>{
        // Same historical parent validation as the outer operation gate.
        // No parent intent has been created yet.
        await WB.assertWorkspaceJournalReady(fs,p,root,()=>require("child_process"),this.localLogRoot());
        await writeJournal(id,"intent",plan);
      },
      outcome:(id:string,value:any)=>writeJournal(id,"outcome",value),
      link:(plan:any,txId?:string)=>{if(reviewOnly)throw Error("Read-only document inspection");return this.runNoteTransaction("Managed document "+plan.sha256+" linked by "+plan.actor,[{path:plan.notePath,before:plan.before,after:plan.after}],txId?{id:txId,actor:plan.actor}:undefined);}
    };
    return {host,policy,resolve,read,exclusive,writeJournal,journal};
  }
  async reviewManagedDocuments(){
    return this.withReadOnlyTransaction(async()=>{
      const {host,resolve,read,journal}=this.managedDocumentService(true),fs=require("fs");
      return WB.inspectDocumentOperations({list:async()=>{const dir=await resolve(journal);if(!dir)return [];try{return await fs.promises.readdir(dir);}catch(e:any){if(e?.code==="ENOENT")return [];throw e;}},record:async(name:string)=>{const bytes=await read(journal+"/"+name);return bytes?JSON.parse(new TextDecoder().decode(bytes)):null;},note:host.note,read,rawRecord:async(name:string)=>{const bytes=await read(journal+"/"+name);return bytes===null?null:new TextDecoder("utf-8",{fatal:true}).decode(bytes);},inspectHistoricalChild:(id:string)=>Promise.resolve(WB.transactionEvidenceStore(fs,require("path"),this.app.vault.adapter.getBasePath()).inspectHistoricalCompletedChild(id)),inspectChild:(id:string)=>WB.transactionEvidenceStore(fs,require("path"),this.app.vault.adapter.getBasePath()).inspectCompletedChild(id)});
    });
  }
  async fingerprintDocuments(rootName:string,contains:string,progress:(s:string)=>void){
    const inventory=await this.documentInventory(true,progress),entries=inventory.entries.filter(e=>(!rootName||e.root===rootName)&&(!contains||e.file.toLowerCase().includes(contains.toLowerCase())));
    const fs=require("fs"),path=require("path"),crypto=require("crypto");
    const rows=await WB.fingerprintDocumentInventory(entries,{fingerprint:async(e:any)=>{
      const root=this.extRootOf(e);if(!root?.path)throw Error("Root unavailable");
      const base=fs.realpathSync(root.path);let at=base;
      for(const part of e.file.split("/")){at=path.join(at,part);const st=await fs.promises.lstat(at);if(st.isSymbolicLink())throw Error("Symlink held for review");}
      const fd=await fs.promises.open(at,"r");try{
        const before=await fd.stat();if(!before.isFile()||before.size>250*1024*1024)throw Error("Not a regular file or exceeds 250 MiB scan limit");
        const hash=crypto.createHash("sha256");let size=0;
        const stream=fd.createReadStream({autoClose:false});
        for await(const chunk of stream){size+=chunk.length;if(size>250*1024*1024)throw Error("File grew beyond scan limit");hash.update(chunk);}
        const after=await fd.stat(),live=await fs.promises.lstat(at);
        if(before.size!==size||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs||after.ino!==live.ino||after.dev!==live.dev||live.isSymbolicLink())throw Error("File changed during scan");
        return {sha256:hash.digest("hex"),size};
      }finally{await fd.close();}
    }},(n:number,total:number)=>progress("Fingerprinted "+n+" / "+total));
    return {rows,groups:WB.documentDuplicateGroups(rows),warnings:inventory.warnings};
  }
  async previewManagedDocument(notePath:string,source:any){
    return this.withSyncTransaction(async()=>{const {host,policy}=this.managedDocumentService();return WB.prepareManagedDocument(host,notePath,source,policy,this.settings.dbOwner,new Date().toISOString());});
  }
  async confirmManagedDocument(plan:any,source:any){
    const guarded=()=>this.withEngineeringMutation(async()=>{
      if(plan.actor!==this.settings.dbOwner)throw Error("Responsible user changed; review again");
      await this.managedTransactionEvidence();
      const {host,policy}=this.managedDocumentService();
      const tx=()=>"TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
      return WB.applyManagedDocument(host,plan,source,policy,crypto.randomUUID(),{binary:plan.action==="create"?tx():null,note:plan.before!==plan.after?tx():null});
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  /** Bounded standalone pilot only. Shared managed workspace policy is unchanged. */
  redlineFileHost(basePath:string,externalOutput=false,writeAccess=false){
    const fs=require("fs"),path=require("path"),writer=WB.desktopEvidenceWriter(fs,path,basePath,writeAccess?this.directoryWritePort(basePath,externalOutput?"redline-output":"vault"):undefined),base=writer.root;
    const checkRoot=()=>{if(fs.realpathSync(basePath)!==base)throw Error("Redline root changed");writer.checkDir(base);};
    const binding=()=>{checkRoot();return writer.rootBinding();};
    const locate=async(rel:string,parents=false):Promise<string|null>=>{
      if(!WB.documentSafeRelative(rel))throw Error("Unsafe redline path");
      checkRoot();const parts=rel.split("/");let at=base;
      for(let i=0;i<parts.length;i++){
        writer.checkDir(at);const part=parts[i]!,names:string[]=await fs.promises.readdir(at);
        if(names.some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Case or Unicode alias: "+rel);
        const parent=at;at=path.join(at,part);
        try{const st=await fs.promises.lstat(at);if(st.isSymbolicLink()||(i<parts.length-1&&!st.isDirectory()))throw Error("Unsafe redline path: "+rel);if(i<parts.length-1)writer.checkDir(at);}
        catch(e:any){if(e?.code!=="ENOENT")throw e;if(i===parts.length-1)return at;if(!parents)return null;writer.ensureChild(parent,part);}
      }
      return at;
    };
    const read=async(rel:string):Promise<Uint8Array|null>=>{
      const p=await locate(rel);if(!p)return null;let st:any;
      try{st=await fs.promises.lstat(p,{bigint:true});}catch(e:any){if(e?.code==="ENOENT")return null;throw e;}
      const safe=(s:any)=>s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.ino!==0n&&s.size<=BigInt(WB.REDLINE_COPY_LIMIT);
      const same=(a:any,b:any)=>safe(a)&&safe(b)&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
      if(!safe(st))throw Error("Unsafe or oversized redline file");
      const fd=await fs.promises.open(p,"r");
      try{const opened=await fd.stat({bigint:true});if(!same(st,opened))throw Error("File changed before read");const bytes=new Uint8Array(await fd.readFile());const after=await fd.stat({bigint:true}),live=await fs.promises.lstat(p,{bigint:true});
        checkRoot();writer.checkDir(path.dirname(p));if(!same(opened,after)||!same(after,live)||BigInt(bytes.length)!==after.size)throw Error("File changed during read");return bytes;
      }finally{await fd.close();}
    };
    const verify=async(rel:string,bytes:Uint8Array)=>{
      if(!WB.documentSafeRelative(rel)||bytes.length>WB.REDLINE_COPY_LIMIT)throw Error("Unsafe or oversized redline verification");
      checkRoot();writer.verifyTarget(rel,bytes);
    };
    const create=async(rel:string,bytes:Uint8Array)=>{
      const allowed=externalOutput?rel.split("/").length===2&&/\.(pdf|png|jpe?g)$/i.test(rel):
        rel.startsWith("Redlines/")||/^_ops\/RedlineExports\/\d{17}[a-z-]{13}\.json$/.test(rel)||/^_ops\/Transactions\/TX-\d+-[a-f0-9]{16}\/(?:after\.bin|prepared\.json|receipt\.json)$/.test(rel);
      if(!allowed||!WB.documentSafeRelative(rel)||!bytes.length||bytes.length>WB.REDLINE_COPY_LIMIT)throw Error("Redline output outside allowed paths or size");
      checkRoot();writer.flush(base);
      const p=await locate(rel,true);if(!p)throw Error("Redline destination unavailable");
      await writer.createExclusive(p,bytes);await verify(rel,bytes);
    };
    const list=async(rel:string):Promise<string[]>=>{
      const dir=await locate(rel);if(!dir)return [];
      try{writer.checkDir(dir);return await fs.promises.readdir(dir);}catch(e:any){if(e?.code==="ENOENT")return [];throw e;}
    };
    const stat=async(rel:string)=>{
      const p=await locate(rel);if(!p)return null;
      try{const st=await fs.promises.lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error("Unsafe redline file");checkRoot();writer.checkDir(path.dirname(p));return {size:st.size,mtime:st.mtimeMs};}catch(e:any){if(e?.code==="ENOENT")return null;throw e;}
    };
    return {locate,read,create,verify,list,stat,binding,preflight:()=>{checkRoot();writer.flush(base);}};
  }
  /** Re-read the original request and competing tasks under the current operation lease. */
  async assertRedlineAction(rec:any){
    const live=await readVault(this.app,undefined,true,p=>p===rec.pick||p===rec.requestRef?.path||p.startsWith("_ops/Flows/")),issue=WB.validateRequestFlowRecord(rec,live)||WB.redlineTargetIssue(rec,live);
    if(issue)throw Error(issue);
    const current=WB.listFlows(live).find((x:any)=>x.rec.guid===rec.guid);
    if(current&&(current.rec.pick!==rec.pick||current.rec.status==="complete"||current.rec.rdlTarget&&JSON.stringify(current.rec.rdlTarget)!==JSON.stringify(rec.rdlTarget)))throw Error("Saved redline target or history changed; preserve for review.");
    if(!rec.vals["rs.stmt"]?.trim())throw Error("Enter the reason for this redline first.");
  }
  async confirmRedlineCopy(rec:any,ref:any,expectedNote:string){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Desktop vault required");
    const root=a.getBasePath();
    // withEngineeringMutation owns the workspace lease for the entire copy/link.
    // Never acquire a second lease inside this non-reentrant operation.
    const guarded=()=>this.withEngineeringMutation(async()=>{
      await this.managedTransactionEvidence();
      if(rec.flow!=="RDL"||rec.author!==this.author||rec.status==="complete"||rec.vals["m.link"])throw Error("Open your own unlinked redline draft first.");
      await this.assertRedlineAction(rec);
      if(rec.rdlSource&&JSON.stringify(rec.rdlSource)!==JSON.stringify({root:ref.root,file:ref.file,rev:ref.rev,sha256:ref.sha256,size:ref.size,kind:ref.kind}))throw Error("Previous copy attempt pins another source.");
      const identity={flowId:rec.flowId,guid:rec.guid,author:rec.author,at:rec.created},plan=WB.planRedlineCopy(rec.pick,expectedNote,ref,identity),files=this.redlineFileHost(root,false,true);
      const note=async(rel:string)=>{const file=this.app.vault.getAbstractFileByPath(rel);return file?.extension==="md"?await this.app.vault.read(file):null;};
      return await WB.applyRedlineCopy({
        note,readCopy:files.read,verifyCopy:files.verify,readSource:async(r:any)=>{const sourceRoot=this.extRootOf(r);if(!sourceRoot?.path)throw Error("Drawing root unavailable");return this.redlineFileHost(sourceRoot.path).read(r.file);},
        createCopy:async(rel:string,bytes:Uint8Array)=>{
          await this.assertRedlineAction(rec);
          const id="TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
          await WB.retainedBinaryCreate({read:files.read,create:files.create,retain:files.create,record:async(p:string,v:unknown)=>files.create(p,new TextEncoder().encode(JSON.stringify(v))),verifyTarget:async(p:string,b:Uint8Array|null)=>{if(b!==null)await files.verify(p,b);else if(await files.read(p)!==null)throw Error("Redline destination appeared");}},{id,actor:rec.author,context:"Redline working copy "+rec.guid,capability:"Exclusive create, exact bytes and file/directory flush checks; no power-loss qualification",at:new Date().toISOString()},rel,bytes);
        },
        link:async(p:any)=>{await this.assertRedlineAction(rec);await this.runNoteTransaction("Link draft redline "+rec.guid,[{path:p.notePath,before:p.before,after:p.after}]);}
      },plan);
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async openRedlineCopy(rec:any){
    const a=this.app.vault.adapter;if(typeof a.getBasePath!=="function")throw Error("Desktop vault required");
    const f=this.app.vault.getAbstractFileByPath(rec.pick),note=f?.extension==="md"?await this.app.vault.read(f):null,rel=rec.vals["m.link"];
    if(!note||!WB.redlineOpenPath(note,{flowId:rec.flowId,guid:rec.guid,author:rec.author,at:rec.created},rel))throw Error("Verified redline association required");
    const files=this.redlineFileHost(a.getBasePath());if(!await files.read(rel))throw Error("Working copy missing");
    // D-0210: open inside Obsidian, where Inkling marks it up
    const file=this.app.vault.getAbstractFileByPath(rel);if(!file)throw Error("Working copy is not in the vault index yet; try again in a moment.");
    await (this.app.workspace.getLeaf?.("tab")??this.app.workspace.getLeaf(true)).openFile(file);
  }
  /** D-0210 (WKB-087): Export — the marked-up working copy goes to the "redlines" folder, the note links it with its comments,
   * and the working copy is retained for reviewed cleanup after both read back. */
  async exportRedline(rec:any,recoverOnly=false){
    const a=this.app.vault.adapter;if(typeof a.getBasePath!=="function")throw Error("Desktop vault required");
    const fs=require("fs"),vroot=a.getBasePath();
    const dest=this.settings.extRoots.find((r:any)=>r.name===WB.REDLINE_EXPORT_ROOT);
    if(!dest?.path)throw Error(`Set the "${WB.REDLINE_EXPORT_ROOT}" folder in Settings → MDSE Workbench → External file folders first.`);
    try{if(!fs.statSync(dest.path).isDirectory())throw 0;}catch{throw Error("The redlines folder cannot be reached: "+dest.path);}
    // The outer engineering mutation owns the lease through export/reconciliation.
    const guarded=()=>this.withEngineeringMutation(async()=>{
      await this.managedTransactionEvidence();
      if(rec.flow!=="RDL"||rec.author!==this.author||rec.status==="complete")throw Error("Open your own active redline flow first.");
      await this.assertRedlineAction(rec);
      if(!rec.vals["d.summary"]?.trim())throw Error("Record the marked-change summary before export or verification.");
      const noteOf=async(p:string)=>{const ff=this.app.vault.getAbstractFileByPath(p);return ff?.extension==="md"?await this.app.vault.read(ff):null;};
      const before=await noteOf(rec.pick);if(before===null)throw Error("The flow's note is missing.");
      const files=this.redlineFileHost(vroot,false,true),output=this.redlineFileHost(dest.path,true,true);
      output.preflight();
      const host={
        note:noteOf,readCopy:files.read,verifyCopy:files.verify,destinationBinding:output.binding,
        readIntent:async(guid:string)=>{const rel="_ops/RedlineExports/"+guid+".json",raw=await files.read(rel);if(raw===null)return null;await files.verify(rel,raw);return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));},
        createIntent:async(intent:any)=>{await this.assertRedlineAction(rec);await files.create("_ops/RedlineExports/"+intent.guid+".json",new TextEncoder().encode(JSON.stringify(intent)));},
        listDest:output.list,createDest:async(rel:string,bytes:Uint8Array)=>{await this.assertRedlineAction(rec);await output.create(rel,bytes);},readDest:output.read,statDest:output.stat,verifyDest:output.verify,
        writeNote:async(p:string,b:string,af:string)=>{await this.assertRedlineAction(rec);await this.runNoteTransaction("Export redline "+rec.guid,[{path:p,before:b,after:af}]);},
      };
      if(recoverOnly){
        if(rec.status==="complete")throw Error("Completed flow requires reviewed change, not local recovery.");
        const identity={flowId:rec.flowId,guid:rec.guid,author:rec.author,at:rec.created};
        return await WB.reconcileRedlineExport(host,rec.pick,before,identity);
      }
      const wc=WB.redlineWorkingCopies(before).find((w:any)=>w.guid===rec.guid);if(!wc)throw Error("No working copy of this flow is on the note.");
      if(!WB.redlineOpenPath(before,{flowId:rec.flowId,guid:rec.guid,author:rec.author,at:rec.created},wc.copyPath))throw Error("Working copy provenance no longer matches the flow; preserve for review.");
      const copy=await files.read(wc.copyPath);if(!copy)throw Error("The working copy is missing: "+wc.copyPath);
      if(require("crypto").createHash("sha256").update(copy).digest("hex")===wc.record.sourceSha256)throw Error("Working copy is unchanged from the source. Mark it up and save before export.");
      let comments:any[]=[];
      if(/\.pdf$/i.test(wc.copyPath)){const pdfjs=await obsidian.loadPdfJs(),doc=await pdfjs.getDocument({data:copy.slice()}).promise,pages:any[]=[];
        try{for(let i=1;i<=doc.numPages;i++)pages.push({page:i,annots:await (await doc.getPage(i)).getAnnotations()});}finally{doc.destroy?.();}
        comments=WB.pdfCommentsOf(pages);}
      const r=await WB.applyRedlineExport(host,rec.pick,before,rec.guid,{root:WB.REDLINE_EXPORT_ROOT,by:this.author,at:new Date().toISOString().slice(0,19),comments,expectedCopySha256:require("crypto").createHash("sha256").update(copy).digest("hex")});
      // Released source is read from its owning location, not the legacy cache.
      return r;
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async attachExternal(notePath: string, kind: string, o: any = {}): Promise<any> {
    if ((await this.noteText(notePath)) === undefined) throw new Error(`${notePath} is not in the vault.`);
    return await new Promise((ok) => new ExtFileModal(this.app, this, notePath, kind, o, ok).open());
  }
  extRootOf(ref:any):any {
    if(ref.root==="vault")return {name:"vault",path:this.app.vault.adapter.basePath};
    if(!WB.portableDocumentRootAllowed(ref.root??""))return null;
    const roots=this.settings.extRoots.filter((r:any)=>r.name.toLowerCase()===ref.root.toLowerCase());
    if(roots.length!==1||roots[0].name!==ref.root||!roots[0].path)return null;
    const path=require("path");if(!path.isAbsolute(roots[0].path))return null;
    return roots[0];
  }
  async openExternal(ref:any){
    if("sha256" in ref)return this.openVerifiedDocument(ref);
    if(!WB.documentSafeRelative(ref.file))throw Error("Unsafe document path");
    const path=this.extRootOf(ref)?.path;if(!path)throw Error("Mapped document root unavailable");
    const host=this.redlineFileHost(path),abs=await host.locate(ref.file);
    if(!abs||!await host.stat(ref.file)||this.extRootOf(ref)?.path!==path)throw Error("Candidate file unavailable");
    await this.openDocumentPath(abs);
  }
  async openDocumentPath(abs:string){
    const shell=require("electron")?.shell,err=shell?await shell.openPath(abs):"no shell";
    if(err)throw Error("Could not open document in its default application");
  }
  async openVerifiedDocument(ref:any){
    const path=this.extRootOf(ref)?.path;if(!path)throw Error("Mapped document root unavailable");
    const host=this.redlineFileHost(path),binding=JSON.stringify(host.binding()),v=await WB.verifyPortableDocument(ref,host);
    if(v.state!=="verified")throw Error(v.reason);
    const abs=await host.locate(ref.file);
    if(!abs||binding!==JSON.stringify(host.binding())||this.extRootOf(ref)?.path!==path)throw Error("Mapping changed; open held");
    await this.openDocumentPath(abs);
  }
  /** Draws an mdse-file block: what it refers to, whether this computer can reach it unchanged, and the file itself. */
  async renderExtBlock(source: string, el: any, ctx: any) {
    const ref = WB.parseExtBlock(source); el.addClass("mdse-ext");
    Object.assign(el.style, { border: "1px solid var(--background-modifier-border)", borderRadius: "8px", padding: "8px 10px", margin: "8px 0" });
    const warn = (e: any) => { e.style.color = "var(--text-error)"; };
    if (!ref) { el.createDiv({ cls: "mdse-ext-warn", text: "MDSE: this external file block needs kind, root and file." }); return; }
    const head = el.createDiv({ cls: "mdse-ext-head" });
    head.createEl("b", { text: `${ref.kind === "drawing" ? "Drawing" : ref.kind === "datasheet" ? "Datasheet" : "Document"}: ` }); head.createSpan({ text: `${ref.root}: ${ref.file}${ref.rev ? ` · revision ${ref.rev}` : ""}` });
    if (ref.drawingRole) head.createSpan({text:" · "+ref.drawingRole+(ref.baseline?" · baseline "+ref.baseline:"")});
    const say = el.createDiv({ cls: "mdse-ext-state" }), acts = el.createDiv({ cls: "mdse-ext-acts" }), view = el.createDiv({ cls: "mdse-ext-view" });
    acts.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin:6px 0"; say.style.fontSize = "12.5px";
    const btn = (t: string, fn: () => void) => { const b = acts.createEl("button", { text: t }); b.onclick = fn; return b; };
    btn("Remove from note", async () => {
      try { await this.noteText(ctx.sourcePath); const plan = WB.planRemoveExtRef(this.files, ctx.sourcePath, ref); if (plan.problems.length || !plan.writes.length) throw new Error(plan.problems[0] ?? "Already removed."); const r = await this.applyPlan(plan); undoNotice(r.message, r.undo); }
      catch (e: any) { new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000); }
    });
    // Resolve the family control policy (the master owns controlMethod), never infer from make/buy or filename.
    const file=this.app.vault.getAbstractFileByPath(ctx.sourcePath),raw=file?await this.app.vault.cachedRead(file):"";
    let masterControl="";
    if(raw&&ref.kind==="drawing"){await this.ensureIndex();const t=WB.extTargetOf(ctx.sourcePath,raw);const masters=[...(this.ix?.notes?.values()??[])].filter((n:any)=>n.meta.partNumber===t.pn&&!n.meta.revision&&n.path!==ctx.sourcePath);
      if(masters.length>1)masterControl="review";else if(masters.length===1){const mf=this.app.vault.getAbstractFileByPath((masters[0] as any).path);masterControl=mf?WB.noteDocumentControl(await this.app.vault.cachedRead(mf))||"review":"review";}}
    if(WB.documentPresentation(ctx.sourcePath,raw,ref,masterControl)!=="inline"){
      const a=head.createEl("a",{text:"Open supporting document",href:WB.externalDocumentHref(ref)});a.onclick=(e:Event)=>{e.preventDefault();void this.openVerifiedDocument(ref).catch((err:any)=>new obsidian.Notice(String(err?.message??err),8000));};
      if(ref.manufacturerParts?.length)say.setText("Reviewed manufacturer applicability: "+ref.manufacturerParts.map((p:any)=>[p.manufacturer||"(manufacturer unknown)",p.mpn].join(" / ")).join("; "));
      else say.setText(ref.kind==="drawing"?"Drawing retained as a link; exact revision control not confirmed.":"Supporting document; opens in its owning system.");
      return;
    }
    if (!nodeFs()) { say.setText("The file is shown in the desktop app only. Its path and hash are recorded in this block."); return; }
    const root = this.extRootOf(ref), abs = root?.path ? extAbs(root.path, ref.file) : null;
    if (root?.path && !abs) { say.setText("The path in this block leaves its folder; it is not opened."); return; }
    const v=await this.extView(ref),state=v.state;
    say.setText(v.reason);
    if(state!=="ok"||!v.bytes){warn(say);return;}
    if (abs && state === "ok" && ref.kind==="drawing" && ref.drawingRole!=="current" && ref.drawingRole!=="redline" && !WB.isRedlineName(ref.file)) btn("Designate current",async()=>{
      try { if((await this.checkExternal(ref)).state!=="verified")throw Error("Source verification failed; current designation blocked."); await this.noteText(ctx.sourcePath); const plan=WB.planCurrentDrawing(this.files,ctx.sourcePath,ref); if(plan.problems.length) throw Error(plan.problems[0]); if(plan.writes.length){const r=await this.applyPlan(plan);undoNotice(r.message,r.undo);} } catch(e:any){new obsidian.Notice("MDSE: "+String(e?.message??e),8000);}
    });
    if (/\.pdf$/i.test(ref.file)) {
      btn("Open full view", () => { this.openExtFullView(ref, 1).catch((e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)); });
      btn("Copy comments to note", () => { this.copyExtComments(ctx.sourcePath, ref, v.bytes!).catch((e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)); });
    }
    if (abs && state === "ok") btn("Open in default app", () => { this.openExternal(ref).catch((e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)); });
    const bytes = v.bytes!;
    if (/\.pdf$/i.test(ref.file)) {
      try {
        const pdfjs = await obsidian.loadPdfJs(), doc = await pdfjs.getDocument({ data: bytes }).promise;
        let shown = 0;
        const more = async (upto: number) => {
          for (let i = shown + 1; i <= Math.min(upto, doc.numPages); i++) {
            const page = await doc.getPage(i), w = Math.max(320, Math.min(view.clientWidth || 700, 1400)), v1 = page.getViewport({ scale: 1 }), sc = w / v1.width, dpr = window.devicePixelRatio || 1, vp = page.getViewport({ scale: sc * dpr });
            const c = view.createEl("canvas"); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); c.style.width = `${Math.floor(vp.width / dpr)}px`; c.style.display = "block"; c.style.marginBottom = "8px";
            await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; shown = i;
          }
          if (shown < doc.numPages && !allBtn) allBtn = btn(`Show all ${doc.numPages} pages`, () => { allBtn?.remove(); more(doc.numPages); });
        };
        let allBtn: any = null; await more(3);
      } catch (e: any) { view.createDiv({ cls: "mdse-ext-warn", text: "Could not draw the PDF: " + String(e?.message ?? e) }); }
    } else if (/\.(png|jpe?g|gif)$/i.test(ref.file)) {
      const img = view.createEl("img"); img.src = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>])); img.style.maxWidth = "100%";
    } else view.createDiv({ cls: "setting-item-description", text: "This file type is not drawn here; use Open in default app." });
  }
  flowStore() {
    const plugin = this, db = () => plugin.flowDb;
    if (!db()) return undefined;
    return {
      saveDraft: (rec: any,baseline?:string|null) => { const d=db();if(!d)throw Error("Local draft database unavailable");WB.saveDraft(d,rec,new Date(),baseline);plugin.saveFlowDbLater(); },
      flush:async()=>{if(!db())throw Error("Local draft database unavailable");await plugin.saveFlowDb();},
      draftReview:(guid:string)=>{const d=db();if(!d)return null;return WB.allFlowDrafts(d,plugin.files,plugin.author).find((r:any)=>r.guid===guid)??null;},
      loadDraft: (guid: string) => (db() ? WB.loadDraft(db(), guid) : null),
      removeDraft: (guid: string) => { const d = db(); if (d) { WB.removeDraft(d, guid); plugin.saveFlowDbLater(); } },
      unsaved: () => (db() ? WB.unsavedDrafts(db()) : []),
      openOn: (el: string, except: string) => (db() ? WB.openFlowsOn(db(), el, except) : []),
    };
  }
  laterRebuild(ms = 1500) { clearTimeout(this.rebuildTimer); if (this.ix) this.rebuildTimer = setTimeout(() => { this.rebuildTimer = null; this.rebuild(); }, ms); }
  trackTickets=new Map<string,object>();
  async track(path: string, file: any) {
    if (!this.ix || !/\.md$/i.test(path) || path.startsWith("99_System/22_Views") ) return;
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
    // A plain note (meeting notes, flow records, documents) that was not and is not a model note cannot change the
    // model: keep the index, adjust its count of skipped notes, and skip the full rebuild. Model notes and 99_System
    // files (parser report, schemas) still rebuild as before.
    if (WB.isIndexedPath(path) && !WB.isGovernedText(before) && !WB.isGovernedText(after) && !this.rebuildTimer && !this.rebuilding) {
      this.ix.skipped += (after !== undefined ? 1 : 0) - (before !== undefined ? 1 : 0);
      if(path.startsWith("_ops/Flows/")){this.reindexFlows();this.apps.forEach((a:any)=>{if(a.lens?.()==="review")a.refresh?.();});}
      // Plain-note changes cannot alter model search or relationship tables.
      return;
    }
    this.laterRebuild();
  }

  /* ---- selection follows the open note ---- */
  syncSelection() {
    const f = this.app.workspace.getActiveFile?.();
    if (f && f.extension === "md" && this.ix?.notes.has(f.path)) this.selected = f.path;
    if (this.selected) this.apps.forEach((a: any) => a.select(this.selected));
  }
  /** D-0082, D-0084: the note cards chosen on a canvas. Obsidian has no event for it, so the chosen cards are read from the canvas's own `selection` (an undocumented internal) every 300 ms while a canvas has been in front, and after a click or key press.
   *  The canvas stays the source when the Workbench panel is clicked: the last canvas that was in front is the one read. One card selects that note; two or more are handed to the panel's Common related lens. */
  canvasLeaf: any = null; canvasKey = "";
  discoveryTimer: any = null; discoveryEpoch = 0; discoveryBusy = false;
  discoveryBoundaryPaths: Set<string> = new Set();
  discoveryPath = "";
  isDiscoveryActive(): boolean {
    const t = this.canvasTarget();
    return !!t && t.path === this.discoveryPath && !!this.previews.get(t.path)?.discovery;
  }
  /** Explicit and automatic exit share one path; temporary candidates vanish, kept cards stay. */
  async stopDiscoveryOnCanvas(): Promise<string> {
    const path = this.discoveryPath;
    ++this.discoveryEpoch;
    clearTimeout(this.discoveryTimer);
    this.discoveryBoundaryPaths.clear();
    this.discoveryPath = "";
    const rec = this.previews.get(path);
    if (!rec?.discovery) return "Discover Related is already off.";
    delete rec.discovery;
    if (this.preview?.path === path) delete this.preview.discovery;
    this.apps.forEach((app: any) => app.refresh?.());
    const target = this.canvasTarget();
    if (target?.path === path) {
      await this.editTarget(target, (raw: string) => {
        const current = parseDoc(raw), clean = WB.clearDiscovery(current);
        return clean.nodes.length !== current.nodes.length || clean.edges.length !== current.edges.length
          ? JSON.stringify({ ...current, nodes: clean.nodes, edges: clean.edges }, null, 2) : null;
      });
    } else {
      await this.editPreview((raw:string)=>{
        const current=parseDoc(raw),clean=WB.clearDiscovery(current);
        return clean.nodes.length!==current.nodes.length||clean.edges.length!==current.edges.length?JSON.stringify({...current,nodes:clean.nodes,edges:clean.edges},null,2):null;
      },path);
    }
    return "Discover Related off. Temporary candidates removed; kept cards preserved.";
  }

  /** Refresh only an MDSE discovery preview. Never touch a saved Canvas or a temporary card being inspected.
   * The debounce epoch prevents stale selections from overwriting newer ones. */
  async refreshDiscoveryOnSelection(path: string, sources: string[], epoch: number): Promise<void> {
    if (epoch !== this.discoveryEpoch) return;
    if (this.discoveryBusy) {
      this.discoveryTimer = setTimeout(() => { void this.refreshDiscoveryOnSelection(path, sources, epoch); }, 180);
      return;
    }
    const rec = this.previews.get(path), t = this.canvasTarget();
    if (!rec?.discovery || !t || t.path !== path) return;
    this.discoveryBusy = true;
    try {
      await this.ensureIndex();
      if (epoch !== this.discoveryEpoch || this.canvasTarget()?.path !== path || !this.previews.get(path)?.discovery) return;
      await this.editTarget(t, (raw: string) => {
        if (epoch !== this.discoveryEpoch) return null;
        const current = parseDoc(raw);
        // Never swallow a user's newly drawn line: it must pass through the governed relationship editor.
        if (WB.cdDrawnLines(current, rec.edgeIds).length) return null;
        const existingEdges = WB.cdEdgeIds(current);
        const anchored = WB.addToCanvas(WB.clearDiscovery(current), this.ix, sources[0]!, sources).doc;
        const result = WB.discoveryOverlay(anchored, this.ix, sources, 24, rec.discovery!);
        const next = { ...current, nodes: result.doc.nodes, edges: result.doc.edges };
        // Register only lines generated by MDSE, never lines the user drew.
        for (const id of WB.cdEdgeIds(next)) if (!existingEdges.has(id)) rec.edgeIds.add(id);
        return JSON.stringify(next, null, 2);
      });
    } catch (e: any) {
      new obsidian.Notice("MDSE discovery refresh failed: " + String(e?.message ?? e), 8000);
    } finally { this.discoveryBusy = false; }
  }

  canvasSelection() {
    const act = this.app.workspace.activeLeaf ?? this.app.workspace.getMostRecentLeaf?.();
    if (act?.view?.getViewType?.() === "canvas") this.canvasLeaf = act;
    const leaf = this.canvasLeaf, view = leaf?.view; if (!view || view.getViewType?.() !== "canvas" || !view.canvas || (view.containerEl && !view.containerEl.isConnected)) return;
    const sel = view.canvas.selection; if (!sel) return;
    const paths: string[] = [];
    let candidateSelected = false, allIdsKnown = true;
    for (const node of sel) {
      let data: any; try { data = node?.getData?.() ?? node?.unknownData ?? node; } catch { continue; }
      const id: unknown = data?.id ?? node?.id;
      if (typeof id !== "string") allIdsKnown = false;
      else if (id.startsWith("mdse-discovery:")) candidateSelected = true;
      const p = WB.cardNotePath({ type: data?.type, file: typeof data?.file === "string" ? data.file : data?.file?.path, text: data?.text });
      if (p && this.ix?.notes.has(p) && !paths.includes(p)) paths.push(p);
    }
    const path = String(view.file?.path ?? "");
    const key = path + "\n" + paths.join("\n") + (candidateSelected ? "\ncandidate" : "");
    if (key === this.canvasKey) return;
    this.canvasKey = key;
    this.apps.forEach((app: any) => app.reloadCanvasIncluded?.(path));
    clearTimeout(this.discoveryTimer);
    ++this.discoveryEpoch;
    if (!paths.length) { this.apps.forEach((a: any) => a.setCanvasSelection?.([])); return; }
    this.selected = paths[0]!; this.apps.forEach((a: any) => { a.setCanvasSelection?.(paths); });
    // Candidate selection is deliberately inert: otherwise clicking Keep could remove its target.
    if (!candidateSelected && allIdsKnown && path === this.discoveryPath && this.previews.get(path)?.discovery) {
      if (paths.some((p) => !this.discoveryBoundaryPaths.has(p))) {
        void this.stopDiscoveryOnCanvas().then((message: string) => new obsidian.Notice("MDSE: " + message, 4500))
          .catch((e: any) => new obsidian.Notice("MDSE: could not stop discovery: " + String(e?.message ?? e), 8000));
        return;
      }
      const epoch = this.discoveryEpoch;
      this.discoveryTimer = setTimeout(() => { void this.refreshDiscoveryOnSelection(path, [...paths], epoch); }, 220);
    }
  }
  onFileOpen(f: any) { if (f && f.extension === "md" && this.ix?.notes.has(f.path)) { this.selected = f.path; this.apps.forEach((a: any) => a.select(f.path)); } }

  /* ---- views ---- */
  panelContextMemory=new Map<string,unknown>();
  async loadPanelContext(){
    let uid:string|null=null;try{uid=WB.workspaceVaultUid(await this.app.vault.adapter.read(".vault.yaml"));}catch{}
    const key=uid?"mdse-workbench.context.v1."+uid+"."+String(this.settings.dbOwner||"local"):"";
    if(!key)return {key,value:null};
    let value=this.panelContextMemory.get(key);
    if(value===undefined)try{const saved=this.app.loadLocalStorage?.(key);value=typeof saved==="string"?JSON.parse(saved):saved;}catch{}
    return {key,value};
  }
  rememberPanelContext(key:string,value:unknown){
    if(!key)return;this.panelContextMemory.set(key,value);
    try{this.app.saveLocalStorage?.(key,JSON.stringify(value));}catch{}
  }
  async showEngineeringItem(path:string){
    await this.openPanel();await this.ensureIndex();
    const panel=this.app.workspace.getLeavesOfType(PANEL).find((l:any)=>l.view?.app_?.focusContext);
    if(!panel)throw Error("Workbench unavailable");
    const error=panel.view.app_.focusContext(path);if(error)throw Error(error);
    panel.view.showWorkspace("engineering");await this.app.workspace.revealLeaf(panel);
  }
  async openPanel(forcePopout = false) {
    const ws = this.app.workspace;
    const requested = forcePopout || this.settings.popout;
    const wantPopout = requested && typeof ws.openPopoutLeaf === "function";
    const leaves: any[] = ws.getLeavesOfType(PANEL) || [];
    const inSidebar = (l: any) => { const root = l?.getRoot?.(); return root === ws.rightSplit || root === ws.leftSplit; };
    let leaf = forcePopout&&wantPopout?leaves.find((l:any)=>!inSidebar(l)):leaves[0];
    if (!leaf) {
      // Moving a panel between an Obsidian side pane and a pop-out requires a new leaf.
      // Remove the previous panel before opening a replacement to avoid duplicate Workbenches.
      for(const old of leaves){if(!["home","engineering"].includes(old.view?.currentSection)||["edit","flow"].includes(old.view?.app_?.lens?.()))throw Error("Return to My work or a read-only engineering view before moving Workbench; current work retained.");}
      for (const old of leaves) old.detach?.();
      leaf = wantPopout ? ws.openPopoutLeaf({ size: { width: 480, height: 820 } }) : ws.getRightLeaf(false);
      await leaf.setViewState({ type: PANEL, active: true });
    }
    ws.revealLeaf(leaf);
    if (requested && !wantPopout) new obsidian.Notice("MDSE: this Obsidian version does not support pop-out windows; opened in sidebar.");
  }
  /** Show a context-specific creation dialog; source/current workspaces remain intact. */
  async openQuickCreate(templateId: string, selectedPath: string): Promise<string> {
    const template = WB.quickTemplate(templateId);
    if (!template) throw new Error("Unknown creation template: " + templateId);
    await this.ensureIndex();
    if (templateId === "part-obsolete" || templateId === "part-current")
      new PartLifecycleModal(this, selectedPath, templateId === "part-obsolete" ? "obsolete" : "current").open();
    else new QuickCreateModal(this, template, selectedPath).open();
    return "";
  }
  /** Workflow navigation stays in the one Workbench sidebar or optional pop-out. */
  async showWorkflowInPanel(area: string, lens: string, selected: string): Promise<void> {
    await this.openPanel();
    await this.ensureIndex();
    const panels = this.app.workspace.getLeavesOfType(PANEL) || [];
    const panel = panels.find((leaf: any) => leaf.view?.app_?.setWorkflow);
    if (!panel) throw new Error("MDSE Workbench panel could not be opened.");
    if (selected && !this.ix?.notes.has(selected)) throw new Error("The selected engineering item is not in the model.");
    panel.view.app_.setWorkflow(area, lens, selected);panel.view.showWorkspace?.("engineering");
    this.app.workspace.revealLeaf(panel);
  }
  async openTable(lens: string) {
    await this.openPanel();
    await this.ensureIndex();
    const panel = (this.app.workspace.getLeavesOfType(PANEL) || []).find((leaf: any) => leaf.view?.app_?.setLens);
    if (!panel) throw new Error("MDSE Workbench panel could not be opened.");
    panel.view.app_.setLens(lens);panel.view.showWorkspace?.("engineering");
    this.app.workspace.revealLeaf(panel);
    this.syncSelection();
  }
  /** Open an isolated, read-only member-connection preview; the current editor and Canvas stay unchanged. */
  async openMemberCanvas(owner: string, key: string): Promise<string> {
    await this.ensureIndex();
    if (!this.ix?.notes.has(owner)) throw new Error("The owning model note is not available.");
    const projection = WB.memberConnectionCanvas(this.ix, owner, key);
    const message = await writePreview(this, projection);
    const count = projection.doc && (projection.doc as any).edges?.length || 0;
    return `${message} Displayed ${count} explicit connection(s) for one SysML usage${projection.unresolved ? ` (${projection.unresolved} unresolved)` : ""}. This is a visual projection only; it does not create model notes or change the source.`;
  }
  /** D-0161: builds a canvas with no limit; over 50 elements the person is asked for a limit (up to 212) and it is built again within it. */
  askCanvasLimit(count: number): Promise<number | null> { return new Promise((resolve) => new LimitModal(this.app, count, resolve).open()); }
  async limited<R extends { notes: number }>(build: () => R): Promise<string> {
    const r = await WB.buildWithLimit(build, (n) => this.askCanvasLimit(n));
    return r ? writePreview(this, r as any) : "Canvas cancelled.";
  }
  async openCanvas(lens: string, spec: unknown, selectedPath = this.selected): Promise<string> {
    await this.ensureIndex();
    if (!selectedPath || !this.ix.notes.has(selectedPath)) throw new Error("Open a model note first.");
    if (lens === "internal") return this.limited(() => WB.internalCanvas(this.ix, selectedPath, (spec as any)?.inherit ?? []));   // D-0097: parts inside the note, ports on its edge; saved per object, next to it
    if (lens === "compare") { const o = (spec as any)?.other; if (!o || !this.ix.notes.has(o)) throw new Error("Choose the note to compare with first."); return this.limited(() => WB.uniqueCanvas(this.ix, selectedPath, o)); }   // D-0104
    const prof = WB.PROFILES.find((p) => p.name === WB.LENS_PROFILE[lens]);
    if (!prof) throw new Error("No canvas for this view.");
    return this.limited(() => WB.toCanvas(this.ix, selectedPath, prof, spec as any));
  }

  /** D-0089: the canvas the person has open in the main window: the last canvas that was in front, else the preview. */
  canvasTarget(): { path: string; leaf: any } | null {
    const act = this.app.workspace.activeLeaf ?? this.app.workspace.getMostRecentLeaf?.();
    if (act?.view?.getViewType?.() === "canvas") this.canvasLeaf = act;
    const leaf = this.canvasLeaf, v = leaf?.view, path: string | undefined = v?.file?.path;
    if (path && v.getViewType?.() === "canvas" && (!v.containerEl || v.containerEl.isConnected) && this.app.vault.getAbstractFileByPath(path)) return { path, leaf };
    const open = this.preview && this.app.workspace.getLeavesOfType("canvas").find((l: any) => l.view?.file?.path === this.preview!.path);
    if (open && this.preview) return { path: this.preview.path, leaf: open };
    // A canvas restored with the workspace or opened in an existing tab may never have been the active leaf.
    // Use it only when there is no doubt which one is meant: the single visible canvas, else the single open one.
    const all: any[] = (this.app.workspace.getLeavesOfType?.("canvas") ?? []).filter((l: any) => l.view?.file?.path);
    const shown = all.filter((l: any) => l.view.containerEl?.isShown?.());
    const only = shown.length === 1 ? shown[0] : all.length === 1 ? all[0] : null;
    return only ? { path: only.view.file.path, leaf: only } : null;
  }
  /** Changes a canvas file; an open canvas is saved first so a card the person just moved is not lost. */
  async editTarget(t: { path: string; leaf: any }, fn: (text: string) => string | null): Promise<void> {
    if(WB.canvasScratchPath(t.path)){
      await this.assertScratchCanvas(t.path);
      try{await t.leaf?.view?.save?.();}catch{/* optional scratch autosave */}
      await this.editPreview(fn,t.path);
    }else await this.coordinateWorkspace("canvas-edit",async()=>{
      this.assertSavedCanvasPath(t.path);
      const managed=this.managedCanvasWorkspace();
      if(managed&&!this.author)throw Error("Register an author code before editing a shared canvas");
      // Obsidian's own autosave is outside MDSE's transaction. Capture its
      // completed state as the baseline; never suppress a failed managed save.
      try{await t.leaf?.view?.save?.();}catch(e){if(managed)throw e;}
      const f=this.app.vault.getAbstractFileByPath(t.path);
      if(!f)throw Error("Canvas missing");
      if(managed){
        const before=await this.app.vault.read(f),after=fn(before);
        if(after!==null&&after!==before)await this.runNoteTransaction("Edit canvas "+t.path,[{path:t.path,before,after}]);
      }else await this.app.vault.process(f,(x:string)=>fn(x)??x);
    });
    this.apps.forEach((app: any) => app.reloadCanvasIncluded?.());
  }
  /** Bring the cards just added into view: they can land below everything already on the canvas. */
  async showAddedCards(t: { path: string; leaf: any }, paths: string[]): Promise<void> {
    try {
      const canvas = t.leaf?.view?.canvas, file = this.app.vault.getAbstractFileByPath(t.path);
      if (!canvas?.zoomToBbox || !file) return;
      const cards = parseDoc(await this.app.vault.read(file)).nodes.filter((n: any) => paths.includes(WB.cardNotePath(n) ?? ""));
      if (!cards.length) return;
      canvas.zoomToBbox({ minX: Math.min(...cards.map((n: any) => n.x)), minY: Math.min(...cards.map((n: any) => n.y)),
        maxX: Math.max(...cards.map((n: any) => n.x + n.width)), maxY: Math.max(...cards.map((n: any) => n.y + n.height)) });
    } catch { /* an internal canvas call: the cards are already written */ }
  }
  /** D-0091: re-read the vault, then bring the open canvas's note cards and Workbench lines up to date with it. */
  async refreshCanvasView(): Promise<string> {
    this.files = await readVault(this.app); await this.rebuild(); await this.ensureIndex();
    const t = this.canvasTarget(); if (!t) return "Index refreshed. Open a canvas in the main window to refresh it too.";
    let res: { redrawn: number; missing: number; linesAdded: number; linesRemoved: number } | null = null, changed = false;
    await this.editTarget(t, (text) => {
      const original = parseDoc(text), r = WB.refreshCanvas(original, this.ix);
      res = r;
      const next = JSON.stringify(r.doc, null, 2);
      changed = r.redrawn + r.linesAdded + r.linesRemoved > 0;
      if (changed) {
        const known = this.previews.get(t.path)?.edgeIds;
        if (known) {
          const oldIds = WB.cdEdgeIds(original);
          for (const edge of r.doc.edges) if (!oldIds.has(edge.id)) known.add(edge.id);
          const retained = WB.cdEdgeIds(r.doc);
          for (const edgeId of known) if (!retained.has(edgeId)) known.delete(edgeId);
        }
      }
      return changed ? next : null;
    });
    const r = res as { redrawn: number; missing: number; linesAdded: number; linesRemoved: number } | null;
    if (!r) return "Could not read that canvas.";
    this.app.workspace.revealLeaf(t.leaf);
    const bits = [r.redrawn ? `${r.redrawn} card${r.redrawn === 1 ? "" : "s"} redrawn` : "", r.linesAdded ? `${r.linesAdded} line${r.linesAdded === 1 ? "" : "s"} added` : "", r.linesRemoved ? `${r.linesRemoved} line${r.linesRemoved === 1 ? "" : "s"} removed` : "", r.missing ? `${r.missing} note${r.missing === 1 ? "" : "s"} not found (shown red)` : ""].filter(Boolean);
    return bits.length ? `Refreshed ${t.path}: ${bits.join(", ")}.` : `${t.path} already matches the vault.`;
  }
  /** The note paths of the cards chosen on the canvas in front, read the same way as canvasSelection(). */
  selectedCardPaths(): string[] {
    const t = this.canvasTarget(), view = t?.leaf?.view, sel = view?.canvas?.selection, paths: string[] = [];
    if (!sel) return paths;
    for (const node of sel) {
      let data: any; try { data = node?.getData?.() ?? node?.unknownData ?? node; } catch { continue; }
      const p = WB.cardNotePath({ type: data?.type, file: typeof data?.file === "string" ? data.file : data?.file?.path, text: data?.text });
      if (p && this.ix?.notes.has(p) && !paths.includes(p)) paths.push(p);
    }
    return paths;
  }
  /** D-0094, D-0095: apply one collapse/expand action to each card chosen on the canvas in front. Kinds: toggle, collapseLayer, expandLayer, collapseAll, expandAll. Nothing in the vault changes. */
  async cardActionOnSelected(kind: string): Promise<string> {
    await this.ensureIndex();
    const t = this.canvasTarget(); if (!t) return "Open a canvas in the main window first.";
    try { await t.leaf?.view?.save?.(); } catch { /* an older canvas view without save */ }
    const paths = this.selectedCardPaths(); if (!paths.length) return "Select one or more note cards on the canvas first.";
    const done = { collapsed: 0, expanded: 0, none: 0 }; let changed = 0, capped = false;
    await this.editTarget(t, (text) => {
      const original = parseDoc(text);
      let doc = original;
      for (const p of paths) { const r = WB.cardAction(doc, this.ix, p, kind); doc = r.doc; done[r.action]++; changed += r.changed; capped = capped || r.capped; }
      if (done.expanded) {
        doc = WB.refreshCanvas(doc, this.ix, { completeRelationships: true }).doc;
        const previous = new Set(original.edges.map((e: any) => e.id));
        const rec = this.previews.get(t.path);
        if (rec) for (const edge of doc.edges) if (!previous.has(edge.id)) rec.edgeIds.add(edge.id);
      }
      return done.collapsed + done.expanded ? JSON.stringify(doc, null, 2) : null;
    });
    this.app.workspace.revealLeaf(t.leaf);
    if (!done.collapsed && !done.expanded) return kind.startsWith("collapse") ? "Nothing to collapse: no parts are shown below the selected cards." : kind.startsWith("expand") ? "Nothing to expand: every part is already on the canvas, or the selected cards have no parts." : "Nothing to do: the selected cards have no parts.";
    const verb = done.collapsed ? `Collapsed ${done.collapsed} card${done.collapsed === 1 ? "" : "s"}, ${changed} card${changed === 1 ? "" : "s"} removed` : `Expanded ${done.expanded} card${done.expanded === 1 ? "" : "s"}, ${changed} card${changed === 1 ? "" : "s"} added`;
    return `${verb}.${capped ? " Stopped at the card limit; use Expand layer to continue." : ""}`;
  }

  /** D-0089: apply the layout rules to the cards of the open canvas. */
  async autoLayoutCanvas(): Promise<string> {
    await this.ensureIndex();
    const t = this.canvasTarget(); if (!t) return "Open a canvas in the main window first.";
    let res: { moved: number; kept: number } | null = null;
    await this.editTarget(t, (text) => { const r = WB.autoLayout(parseDoc(text), this.ix); res = r; return r.moved ? JSON.stringify(r.doc, null, 2) : null; });
    const r = res as { moved: number; kept: number } | null;
    if (!r) return "Could not read that canvas.";
    this.app.workspace.revealLeaf(t.leaf);
    return r.moved ? `Laid out ${r.moved} card${r.moved === 1 ? "" : "s"} on ${t.path}${r.kept ? `; ${r.kept} other card${r.kept === 1 ? "" : "s"} (not notes) left where ${r.kept === 1 ? "it was" : "they were"}` : ""}.` : "Nothing moved: the cards already follow the layout rules.";
  }

  /** D-0088: a new canvas preview of one assembly: the note, its parent assemblies above, its direct parts or every layer of parts below. */
  async openStructureCanvas(path: string, mode: "direct" | "full"): Promise<string> {
    await this.ensureIndex();
    if (!this.ix.notes.has(path)) throw new Error("Select a note first.");
    return this.limited(() => WB.structureCanvas(this.ix, path, mode));
  }

  /** D-0140: picked notes always open a new canvas; "Add to canvas" is the way to add to the open one (D-0083). */
  async openPickCanvas(paths: string[], label: string, relations: boolean, group: boolean, replace: boolean): Promise<string> {
    await this.ensureIndex();
    return this.limited(() => WB.pickCanvas(this.ix, paths, { relations, label, group }));
  }

  /** D-0082: put notes on the canvas preview next to the selected note's card. With no preview open, the selected note and these make a new one. */
  async addToCanvasPreview(anchor: string | null, paths: string[], relations = true, replace = false, rowUnder: string | null = null, expectedCanvasPath?: string): Promise<string> {
    await this.ensureIndex();
    if (paths.length > WB.CANVAS_WARN_AT) { const n = await this.askCanvasLimit(paths.length); if (n === null) return "Canvas cancelled."; paths = paths.slice(0, n); }   // D-0161
    const place = (doc: any) => rowUnder ? WB.addChildren(doc, this.ix, rowUnder, paths, { relations }) : WB.addToCanvas(doc, this.ix, anchor, paths, { relations });
    const target = replace ? null : this.canvasTarget();
    if (expectedCanvasPath && target?.path !== expectedCanvasPath) throw new Error("Canvas target changed or closed; no notes were added. Recheck the destination.");
    if (target) {                                                                    // D-0089: the canvas that is open in the main window, whichever file it is
      let res: { added: number; present: number; linesAdded: number; linesRemoved: number } | null = null;
      await this.editTarget(target, (text) => {
        const original = parseDoc(text), placed = place(original);
        if (!placed.added) { res = { added: 0, present: placed.present, linesAdded: 0, linesRemoved: 0 }; return null; }
        // Rebuild all modeled relationships between the visible cards after every Workbench addition.
        // The model index is read-only, and canvas card coordinates and user-drawn edges are retained.
        const synced = WB.refreshCanvas(placed.doc, this.ix, { completeRelationships: true });
        const previous = new Set(original.edges.map((e: any) => e.id));
        const rec = this.previews.get(target.path);
        if (rec) for (const edge of synced.doc.edges) {
          if (!previous.has(edge.id)) rec.edgeIds.add(edge.id); // do not misclassify generated lines as user-drawn
        }
        res = { added: placed.added, present: placed.present, linesAdded: placed.lineIds.length + synced.linesAdded - synced.linesRemoved, linesRemoved: synced.linesRemoved };
        return JSON.stringify(synced.doc, null, 2);
      });
      const r = res as { added: number; present: number; linesAdded: number; linesRemoved: number } | null;
      if (!r) return "Could not read that canvas.";
      this.app.workspace.revealLeaf(target.leaf);
      if (r.added) await this.showAddedCards(target, paths);
      return r.added ? `Added ${r.added} note${r.added === 1 ? "" : "s"} to ${target.path}${r.present ? ` (${r.present} already there)` : ""}. Modeled relationships refreshed automatically; existing cards stayed in place.` : r.present ? "Those notes are already on the canvas." : "Nothing to add.";
    }
    const all = [...(anchor ? [anchor] : []), ...paths], r = rowUnder ? place({ nodes: [], edges: [] }) : WB.addToCanvas({ nodes: [], edges: [] }, this.ix, anchor, all, { relations });   // no canvas open: start one with the same placement rules (D-0085)
    return writePreview(this, { doc: r.doc, fileName: `Canvas - ${(anchor ? this.ix.notes.get(anchor)?.title : "") || "picked notes"}.canvas`.replace(/[\\/:*?"<>|#^[\]]/g, " "), notes: r.added, unresolved: 0, capped: false, groups: 0 });
  }

  /** Read membership from the actual active Canvas, including saved canvases (never from a stale Workbench checkbox cache). */
  async canvasIncluded(): Promise<{ canvas: string | null; included: string[] }> {
    const target = this.canvasTarget();
    if (!target) return { canvas: null, included: [] };
    // A membership query must be read-only. Calling CanvasView.save() here can overwrite
    // the programmatic included-element update with an older in-memory Canvas snapshot,
    // and spuriously fire draw-to-relate detection on an otherwise unchanged view.
    const file = this.app.vault.getAbstractFileByPath(target.path);
    if (!file) return { canvas: null, included: [] };
    const doc = parseDoc(await this.app.vault.read(file));
    return { canvas: target.path, included: [...new Set<string>(doc.nodes
      .filter((n: any) => n.type !== "group" && !String(n.id).startsWith("mdse-discovery:"))
      .map((n: any) => WB.cardNotePath(n)).filter((p: any): p is string => typeof p === "string" && this.ix?.notes.has(p)))] };
  }
  /** Apply one list's checked/unchecked membership atomically to the open Canvas.
   * Only cards from that list are eligible for removal; no SysML note or relationship is edited. */
  async updateCanvasIncluded(anchor: string, scope: string[], checked: string[], directChildren: string[] = []): Promise<string> {
    await this.ensureIndex();
    const eligible = [...new Set(scope)].filter((p) => this.ix.notes.has(p));
    if (!eligible.length) return "No governed elements are available in this list.";
    const wanted = [...new Set(checked)].filter((p) => eligible.includes(p));
    const target = this.canvasTarget();
    if (!target) {
      if (!wanted.length) return "No Canvas is open and nothing is checked.";
      return this.addToCanvasPreview(wanted.includes(anchor) ? anchor : null, wanted);
    }
    let changes: { added: number; removed: number; unchanged: number } | null = null;
    await this.editTarget(target, (text) => {
      const current = parseDoc(text);
      const updated = WB.updateIncludedCanvas(current, this.ix, eligible, wanted, anchor, directChildren);
      changes = { added: updated.added, removed: updated.removed, unchanged: updated.unchanged };
      if (!updated.added && !updated.removed) return null;
      const rec = this.previews.get(target.path);
      if (rec) {
        const old = new Set(current.edges.map((e: any) => e.id));
        for (const edge of updated.doc.edges) if (!old.has(edge.id)) rec.edgeIds.add(edge.id);
        const kept = new Set(updated.doc.edges.map((e: any) => e.id));
        for (const id of rec.edgeIds) if (!kept.has(id)) rec.edgeIds.delete(id);
      }
      return JSON.stringify(updated.doc, null, 2);
    });
    this.app.workspace.revealLeaf(target.leaf);
    const c = changes as { added: number; removed: number; unchanged: number } | null;
    if (!c) return "Could not read the current Canvas.";
    return `Updated included elements on ${target.path}: ${c.added} added, ${c.removed} removed, ${c.unchanged} retained. Other cards and model notes unchanged.`;
  }

  /** Preview related candidates on a new scratch Canvas; never modify an existing saved canvas. */
  async discoverRelatedOnCanvas(paths: string[], mode: { workflow: "document" | "define" | "structure" | "verify"; all: boolean } = { workflow: "document", all: false }): Promise<string> {
    await this.ensureIndex();
    const sources = [...new Set(paths)].filter((p) => this.ix.notes.has(p));
    if (!sources.length) return "Select a governed engineering note first.";
    const target = this.canvasTarget();
    let current: any = { nodes: [], edges: [] };
    if (target) {
      try { await target.leaf?.view?.save?.(); } catch { /* Canvas view may not expose save */ }
      const file = this.app.vault.getAbstractFileByPath(target.path);
      if (file) current = parseDoc(await this.app.vault.read(file));
    }
    const kept = WB.clearDiscovery(current);
    const anchored = WB.addToCanvas(kept, this.ix, sources[0]!, sources).doc;
    const result = WB.discoveryOverlay(anchored, this.ix, sources, 24, mode);
    const name = String(this.ix.notes.get(sources[0]!)?.title ?? "Engineering elements").slice(0, 65).replace(/[\\/:*?"<>|#^[\]]/g, " ");
    const msg = await writePreview(this, { doc: { ...current, nodes: result.doc.nodes, edges: result.doc.edges },
      fileName: `Discovery - ${name}.canvas`, notes: result.doc.nodes.length, unresolved: 0,
      capped: result.shown < result.available, groups: 0 });
    if (this.preview) {
      this.preview.discovery = { ...mode }; // Only discovery previews auto-refresh.
      this.discoveryPath = this.preview.path;
      this.discoveryBoundaryPaths = WB.discoveryBoundary(this.ix, sources, mode);
    }
    this.canvasKey = ""; // A newly opened preview is a distinct selection context.
    return `${msg} ${result.shown} discovery candidate(s) shown of ${result.available} available (${mode.all ? "all relationships" : mode.workflow}). Discovery follows the original element and its directly related elements, stops outside that group, or can be turned off manually. Kept cards remain; temporary candidates are not saved.`;
  }

  /** Promote or dismiss only selected discovery candidates on the active scratch preview. */
  async changeSelectedDiscovery(action: "keep" | "dismiss"): Promise<string> {
    await this.ensureIndex();
    const t = this.canvasTarget();
    if (!t || !this.previews.has(t.path)) return "Open an MDSE discovery preview first.";
    const paths = this.selectedCardPaths();
    if (!paths.length) return "Select one or more discovery candidate cards first.";
    let changed = 0;
    await this.editTarget(t, (text) => {
      const original = parseDoc(text);
      const r = action === "keep" ? WB.keepDiscoveryCandidates(original, this.ix, paths) : WB.dismissDiscoveryCandidates(original, paths);
      changed = "kept" in r ? r.kept : r.dismissed;
      if (!changed) return null;
      return JSON.stringify({ ...original, nodes: r.doc.nodes, edges: r.doc.edges }, null, 2);
    });
    return changed ? `${action === "keep" ? "Kept" : "Dismissed"} ${changed} candidate(s). ${action === "keep" ? "They will be included when you save this canvas." : "Kept cards were not changed."}` : "No temporary candidates were selected.";
  }

  /* ---- saving a preview ---- */
  folderChoices(): string[] {
    const def = this.settings.defaultFolder || WB.SAVED_DIR, skip = (f: string) => f === "" || f === "/" || f.startsWith(".") || f === WB.PREVIEW_DIR || f.startsWith(WB.PREVIEW_DIR + "/");
    const all = this.app.vault.getAllLoadedFiles().filter((f: any) => f.children !== undefined).map((f: any) => String(f.path)).filter((f: string) => !skip(f)).sort();
    return [...new Set([...(this.preview?.saveFolder ? [this.preview.saveFolder] : []), def, ...(this.settings.lastFolder ? [this.settings.lastFolder] : []), ...all])];
  }
  saveWithPicker(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.targetPreview()) { reject(new Error("No preview to save. Open a canvas preview first.")); return; }
      let chosen = false;
      const m = new PickModal(this.app, "Save canvas in which folder?", this.folderChoices(), (f: string) => f, (f: string) => { chosen = true; savePreview(this, f).then(resolve, reject); });
      const close = m.onClose?.bind(m); m.onClose = () => { close?.(); setTimeout(() => { if (!chosen) resolve("Save cancelled. The preview is still open."); }, 150); };
      m.open();
    });
  }

  /* ---- Review actions (D-0025): the only edits to model notes ---- */
  /** D-0146: add a word to a category in the vault's category list and set that category on the parts it places. One undo puts every file back. */
  async applyCategoryWord(word: string, category: string, paths: string[]): Promise<{ message: string; undo: () => Promise<string> }> {
    const w = word.trim().toUpperCase(), cat = category.trim();
    if (!/^[A-Z][A-Z0-9]+$/.test(w)) throw new Error(`"${word}" is not a single word.`);
    if (!cat || /[\\/:*?"<>|]/.test(cat)) throw new Error("The category name cannot be used as a folder name.");
    const table = this.files.get(WB.CATEGORY_RULES_PATH) ?? null;
    let next: string;
    if (table === null) { const r = WB.DEFAULT_CATEGORY_RULES.map((x: { category: string; words: string[] }) => ({ ...x, words: [...x.words] })); const t = r.find((x: { category: string }) => x.category === cat); if (t) { if (!t.words.includes(w)) t.words.push(w); } else r.push({ category: cat, words: [w] }); next = WB.renderCategoryRules(r); }
    else {
      const lines = table.split("\n"), at = lines.findIndex((l) => { const m = /^- (.+?):(?: (.*))?$/.exec(l); return !!m && m[1]!.trim().replace(/\s*\[[^\]]+\]$/, "") === cat; });   // D-0208: "- Subtype [Type]: ..." lines
      if (at >= 0) { if (!lines[at]!.split(/\s+/).includes(w)) lines[at] = lines[at]!.replace(/\s*$/, "") + " " + w; }
      else { let last = -1; lines.forEach((l, i) => { if (/^- .+: /.test(l) && !/ also: /.test(l)) last = i; }); lines.splice(last + 1, 0, `- ${cat}: ${w}`); }
      next = lines.join("\n");
    }
    const tf = this.app.vault.getAbstractFileByPath(WB.CATEGORY_RULES_PATH);
    const checked = WB.parseCategoryRules(next); if (checked.problems?.length) throw new Error("The category list would have problems: " + checked.problems.join("; "));
    const actual=tf?await this.app.vault.read(tf):null;
    if(actual!==table)throw Error("Category rules changed; refresh before applying");
    const writes:Array<{path:string;before:string|null;after:string}>=[];
    if(table!==next)writes.push({path:WB.CATEGORY_RULES_PATH,before:table,after:next});
    let set=0;const type=WB.bomTypeOfCategory(cat,checked.rules??[]);   // D-0208: the part also gets the type of its subtype
    for(const p of [...new Set(paths)]){
      if(p===WB.CATEGORY_RULES_PATH)throw Error("Invalid category target");
      const f=this.app.vault.getAbstractFileByPath(p);if(!f)continue;
      const before=await this.app.vault.read(f);let r=MDSE.setFrontmatterField(before,"bomCategory",cat),after=r.changed?r.text:before;
      if(type){const t=MDSE.setFrontmatterField(after,"bomType",type);if(t.changed)after=t.text;else if(t.reason==="FIELD_MISSING")after=after.replace(/^bomCategory:.*$/m,(l:string)=>l+(after.includes("\r\n")?"\r\n":"\n")+"bomType: "+type);}
      if(after!==before){writes.push({path:p,before,after});set++;}
    }
    return this.applyPlan({summary:`Added ${w} to ${cat} and set the category on ${set} part${set===1?"":"s"}.`,writes,problems:[]});
  }
  async updateNote(path: string, change: any): Promise<{ message: string; undo: () => Promise<string> }> {
    const note = this.ix?.notes.get(path), file = this.app.vault.getAbstractFileByPath(path);
    if (!note || !file) throw new Error("That note is not in the index. Refresh and try again.");
    if (change.kind === "status" && note.type !== "Issue") throw new Error("Status can be changed here for Issue notes only.");
    if (change.kind !== "status" && change.kind !== "removeFlag") throw new Error("Unsupported change.");
    const before=this.files.get(path);if(before===undefined)throw Error("Missing review baseline. Refresh first.");
    const r=change.kind==="status"?MDSE.setFrontmatterField(before,"status",change.value):MDSE.removeFlag(before,change.type,change.title,change.nth);
    if(!(r.changed??r.removed))throw Error(r.reason==="FLAG_NOT_FOUND"?"That flag is no longer in the note.":r.reason?"Not changed ("+r.reason+").":"Nothing to change.");
    const summary=change.kind==="status"?"Set status of "+note.title+" to "+change.value+".":"Resolve flag "+change.title+" in "+note.title+".";
    return this.applyPlan({summary,writes:[{path,before,after:r.text}],problems:[]});
  }

  /* ---- Edit lens (D-0030): apply a previewed plan; every file is checked against what the preview was built from ---- */
  /** Shared transaction adapter: normal replacements compare inside vault.process.
   * Create/delete are guarded but not cross-process atomic; recovery intent is
   * retained as private-vault JSON, outside model note indexing. */
  async managedTransactionEvidence(requireClear=true){
    const adapter=this.app.vault.adapter;if(typeof adapter.getBasePath!=="function")return null;
    const fs=require("fs"),path=require("path"),root=adapter.getBasePath();
    const managed=WB.workspaceCoordination(fs,path,root).managed();
    if(!managed){
      // GOV-035, D-0201: a SharePoint vault keeps its logs on this PC. Writes use exclusive create and readback
      // (the protection vault logs have without Git); the shared store reads and checks them.
      const local=this.localLogRoot();
      if(local){
        if(requireClear){WB.assertApplicationWriteReady(fs,path,root,false);WB.assertApplicationWriteReady(fs,path,local,false);}
        const store=WB.transactionEvidenceStore(fs,path,local);
        return {...store,localOnly:true,create:(rel:string,bytes:Uint8Array)=>WB.localLogCreate(fs,path,local,rel,bytes)};
      }
      if(requireClear)WB.assertApplicationWriteReady(fs,path,root,false);return null;
    }
    const {runner}=this.makeGitRunner(),ignored=await runner.run(["--no-optional-locks","check-ignore","--no-index","--","_ops/Transactions/probe/prepared.json"]),tracked=await runner.run(["--no-optional-locks","ls-files","--","_ops/Transactions"]);
    if(ignored.code!==0||tracked.code!==0||tracked.stdout.length)throw Error("Transaction evidence must be ignored and untracked");
    const port=this.directoryWritePort(root);
    return requireClear?WB.assertApplicationWriteReady(fs,path,root,true,port):WB.transactionEvidenceStore(fs,path,root,port);
  }
  /** GOV-035, D-0201: this PC's log folder for a SharePoint vault; null for a Git or unspecified vault. */
  localLogRoot():string|null{
    const a=this.app.vault.adapter;if(typeof a.getBasePath!=="function")return null;
    const fs=require("fs"),path=require("path"),root=a.getBasePath();
    let marker:string|null=null;try{marker=fs.readFileSync(path.join(root,".vault.yaml"),"utf8");}catch{marker=null;}
    if(WB.localLogsMode(marker)!=="sharepoint")return null;
    return WB.localTransactionRoot(fs,path,require("os").homedir(),(globalThis as any).process.env,(globalThis as any).process.platform,marker);
  }
  async inspectWorkspaceLease(){
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Desktop filesystem workspace required");
    return WB.workspaceCoordination(require("fs"),require("path"),a.getBasePath()).diagnose();
  }
  async recordTransactionReview(id:string,expected:any,reason:string){
    const actor=this.settings.dbOwner;
    const guarded=()=>this.withSyncTransaction(async()=>{
      if(actor!==this.settings.dbOwner)throw Error("Selected user changed; inspect again");
      const store=await this.managedTransactionEvidence(false);
      if(!store||(store as any).localOnly)throw Error("Managed desktop workspace required");
      return store.recordReview(id,expected,actor,reason);
    });
    const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;
  }
  async inspectTransactionEvidence(id?:string){
    // Inspection is not a managed mutation. Do not acquire/create a filesystem
    // lease or require ignored/untracked evidence just to diagnose a hold.
    const a=this.app.vault.adapter;
    if(typeof a.getBasePath!=="function")throw Error("Desktop filesystem workspace required for transaction inspection");
    const release=this.syncGate.tryAcquire("transaction");if(!release)throw Error("Another operation is active; retry inspection");
    try{
      const local=this.localLogRoot(),store=WB.transactionEvidenceStore(require("fs"),require("path"),local??a.getBasePath());
      if(id)return await store.reviewWithEligibility(id);
      // a SharePoint vault: this PC's logs, then any older logs still in the vault
      return local?[...store.inspect(),...WB.transactionEvidenceStore(require("fs"),require("path"),a.getBasePath()).inspect()]:store.inspect();
    }finally{release();}
  }
  async runNoteTransaction(summary:string, writes:Array<{path:string;before:string|null;after:string|null}>,identity?:{id:string;actor:string},consecutiveNewIds=false):Promise<void>{
    const retained=WB.definitionHistoryWriteIssue(writes);if(retained)throw Error(retained);
    // Apply is serialized under the workspace mutation guard. Never rely on
    // the UI index for a new identity: another note may claim it at a different
    // path after the preview. Do this before preparing any transaction journal.
    const creations=writes.filter(w=>w.before===null&&w.after!==null&&/\.md$/i.test(w.path)&&!/^99_System\//.test(w.path));
    if(creations.some(w=>{try{const m=MDSE.parse(w.after!).meta;return !!(m.uid||m.type&&m.id);}catch{return false;}})){
      const live=await readVault(this.app,undefined,true);
      const clashes=MDSE.identityWriteClashes(live,creations.map(w=>({path:w.path,content:w.after!})),{consecutiveNewIds});
      if(clashes.length){
        this.files=live;this.laterRebuild(0);
        throw Error("Identity allocation changed; refresh and preview again. "+clashes.slice(0,5).join("; "));
      }
    }
    const id=identity?.id??"TX-"+Date.now()+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),v=>v.toString(16).padStart(2,"0")).join("");
    const root="_ops/Transactions/"+id, vault=this.app.vault, evidence=await this.managedTransactionEvidence();
    const disk=vault.adapter,fs=typeof disk.getBasePath==="function"?require("fs"):null,nodePath=fs?require("path"):null;
    const target=fs&&WB.workspaceCoordination(fs,nodePath,disk.getBasePath()).managed()?WB.desktopEvidenceWriter(fs,nodePath,disk.getBasePath(),this.directoryWritePort(disk.getBasePath())):null;
    const read=async(path:string):Promise<string|null>=>{const file=vault.getAbstractFileByPath(path);return file?await vault.read(file):null;};
    const createVerified=async(path:string,text:string)=>{
      if(evidence){evidence.create(path,new TextEncoder().encode(text));return;}
      if(await read(path)!==null)throw Error("Transaction journal already exists: "+path);
      await ensureFolder(this.app,path.slice(0,path.lastIndexOf("/")));await vault.create(path,text);
      if(await read(path)!==text)throw Error("Transaction journal readback failed: "+path);
    };
    const adapter={
      read,equal:(a:string,b:string)=>a===b,
      compareWrite:async(path:string,expected:string|null,next:string|null)=>{
        if(await read(path)!==expected)throw Error("Target changed: "+path);
        target?.verifyTarget(path,expected);
        const file=vault.getAbstractFileByPath(path);
        if(expected===null){
          if(next===null)return;
          await ensureFolder(this.app,path.includes("/")?path.slice(0,path.lastIndexOf("/")):"");
          if(vault.getAbstractFileByPath(path))throw Error("Target appeared: "+path);
          await vault.create(path,next);
        }else if(next===null){
          if(!file||await vault.read(file)!==expected)throw Error("Delete baseline changed: "+path);
          await vault.delete(file);
        }else{
          if(!file)throw Error("Target missing: "+path);
          await vault.process(file,(cur:string)=>{if(cur!==expected)throw Error("Target changed: "+path);return next;});
        }
        target?.verifyTarget(path,next);
      },
      prepare:async(meta:any,operations:any[])=>createVerified(root+"/prepared.json",JSON.stringify({meta,operations},null,2)),
      finish:async(receipt:any)=>{if(target&&receipt.state==="completed")for(const write of writes)if(write.before!==write.after)target.verifyTarget(write.path,write.after);await createVerified(root+"/receipt.json",JSON.stringify(receipt,null,2));}
    };
    try{await WB.txExecute(adapter,{id,actor:identity?.actor??(this.author||"unknown"),context:summary,capability:target?"Guarded Obsidian edits; independent target byte/file/directory flush checks; no multi-file atomicity":"Obsidian process compare for replacement; guarded create/delete; no multi-file atomicity",at:new Date().toISOString()},writes,typeof vault.adapter.getBasePath==="function"?"hold":"guarded-compensation");}
    finally{
      // Re-read rather than assuming rollback succeeded or a failed write was untouched.
      for(const w of writes){if(!/\.md$/i.test(w.path))continue;try{const t=await read(w.path);if(t===null)this.files.delete(w.path);else this.files.set(w.path,t);}catch{/* next rebuild reads disk */}}
      if(writes.some(w=>/\.md$/i.test(w.path)))this.laterRebuild(200);
    }
  }
  txQueue:Promise<unknown>=Promise.resolve();
  async applyPlan(plan: { summary: string; writes: Array<{ path: string; before: string | null; after: string; remove?: boolean }>; problems: string[]; readChecks?: {path:string;sha256:string}[]; reviewedRequirementDraft?: {proposalPath:string;proposalHash:string;sourceHash:string;afterHash:string}; lineageRecovery?: {path:string;action:string;headHash:string;at:string;proposalPath?:string;reason?:string;refUid?:string;priorText?:string} }): Promise<{ message: string; undo: () => Promise<string> }> {
    if (plan.problems.length || !plan.writes.length) throw new Error(plan.problems[0] ?? "Nothing to write.");
    const enqueue=<T>(fn:()=>Promise<T>):Promise<T>=>{const guarded=()=>this.withEngineeringMutation(fn);const run=this.txQueue.then(guarded,guarded);this.txQueue=run.catch(()=>{});return run;};
    return enqueue(async()=>{
      if(plan.reviewedRequirementDraft){
        const live=await readVault(this.app,undefined,true),fresh=WB.planReviewedRequirementDraft(live,this.author,plan.reviewedRequirementDraft);
        if(fresh.problems.length||JSON.stringify(fresh.writes)!==JSON.stringify(plan.writes))throw Error(fresh.problems[0]??"Reviewed requirement draft preview changed.");
      }
      if(plan.lineageRecovery){
        const live=await readVault(this.app,undefined,true),fresh=WB.planProcedureRecovery(live,this.author,plan.lineageRecovery);
        if(fresh.problems.length||JSON.stringify(fresh.writes)!==JSON.stringify(plan.writes))throw Error(fresh.problems[0]??"Procedure recovery preview changed.");
      }else if(!plan.reviewedRequirementDraft&&plan.writes.some(w=>WB.isDefinitionHistoryPath(w.path)))throw Error("Procedure history is recorded only with a reviewed Procedure version.");
      if(plan.readChecks?.length){
        const paths=new Set(plan.readChecks.map(c=>c.path)),live=await readVault(this.app,undefined,true,p=>paths.has(p));
        for(const c of plan.readChecks){const raw=live.get(c.path);if(raw===undefined||WB.sha256Text(raw)!==c.sha256)throw Error("A pinned NEW source changed or is unavailable; preview again.");}
      }
      if(plan.writes.some(w=>w.path.startsWith("_ops/Requests/")&&(w.before!==null||w.remove)))throw Error("Submitted requests are retained; do not overwrite or delete their originals.");
      if(plan.writes.some(w=>w.path.startsWith("_ops/Flows/")&&w.before!==null&&WB.parseFlowNote(w.before)?.flow==="REV"))throw Error("Submitted or historical Review evidence cannot be overwritten or removed.");
      // A restored proposal was just recomputed from its retained record; it is not a new save.
      const linked=plan.lineageRecovery?[]:plan.writes.filter(w=>w.path.startsWith("_ops/Flows/")&&w.after.includes("```mdse-flow"));
      if(linked.length){
        const targets=new Set<string>();for(const w of linked){const rec=WB.parseFlowNote(w.after);if(rec?.pick)targets.add(rec.pick);if(rec?.requestRef?.path)targets.add(rec.requestRef.path);}
        // Specify verifies the complete working-tree identity and specialization graph, including ancestors and pinned references.
        const fullSpecificationScope=linked.some(w=>["SPC","CHG","REV","TPL","VCS","RQD","FME"].includes(WB.parseFlowNote(w.after)?.flow??""));
        const live=await readVault(this.app,undefined,true,fullSpecificationScope?undefined:p=>targets.has(p)||p.startsWith("_ops/Flows/"));
        for(const w of linked){
          const rec=WB.parseFlowNote(w.after),issue=WB.validateRequestFlowWrite(w.after,live);
          if(issue)throw Error(issue);
          if(rec&&["TPL","VCS","RQD","FME"].includes(rec.flow)){
            if(rec.author!==this.author||plan.writes.length!==1||w.remove||w.path!==`_ops/Flows/${rec.flowId}.md`)throw Error("Only the registered task author may save this single draft record.");
            const d=WB.flowDef(rec.flow),fresh=d?WB.planSaveFlow(d,rec,live):null;
            if(!fresh||fresh.problems.length||fresh.writes.length!==1||fresh.writes[0].before!==w.before||fresh.writes[0].after!==w.after)throw Error(fresh?.problems[0]??"Draft scope or canonical record changed; review again.");
          }
          if(rec?.flow==="REV"){
            if(rec.author!==this.author||plan.writes.length!==1||w.before!==null||w.remove||w.path!==`_ops/Flows/${rec.flowId}.md`)throw Error("Review recommendation must be a create-only single record by its local author.");
          }
          if(rec?.flow==="CHG"){
            if(rec.author!==this.author)throw Error("Only the registered task author may save Change work.");
            if(rec.changeProposal&&(plan.writes.length!==1||w.remove))throw Error("Change proposal submission must write only the retained proposal record.");
          }
          if(rec?.flow==="RDL"){
            if(rec.status==="complete")throw Error("Controlled redline closure is not qualified.");
            if(rec.rdlDraft){const held=WB.redlinePreparedIssue(rec,live);if(held)throw Error(held);}
            const prior=live.get(w.path);if(prior){const old=WB.parseFlowNote(prior);if(!old||old.pick!==rec.pick||old.status==="complete"||old.rdlTarget&&JSON.stringify(old.rdlTarget)!==JSON.stringify(rec.rdlTarget))throw Error("Existing redline identity or history differs; review required.");}
          }
        }
      }
      const freshPartWrites=plan.writes.filter(w=>WB.newNumberIdentity(w.after)?.kind==="part"&&!(w.before!==null&&WB.newNumberIdentity(w.before)));
      // A local preview can age even while the window stays open. Read under the
      // local lease; this does not establish remote serialization or authorization.
      const numberFiles=freshPartWrites.length?await readVault(this.app,undefined,true):this.files;
      if(freshPartWrites.length)WB.assertSequentialPartIssues(numberFiles,plan.writes);
      const numberedWrites=WB.withNumberRegister(numberFiles,plan.writes,this.author||"unknown",new Date()) as Array<{path:string;before:string|null;after:string;remove?:boolean}>;
      const numberedPaths=new Set(plan.writes.filter(w=>WB.newNumberIdentity(w.after)&&!(w.before!==null&&WB.newNumberIdentity(w.before))).map(w=>w.path));
      const writes=numberedWrites.map(w=>({path:w.path,before:w.before,after:w.remove?null:w.after}));
      await this.runNoteTransaction(plan.summary,writes,undefined,true);
      const undo=()=>enqueue(async()=>{
        if(plan.lineageRecovery&&plan.lineageRecovery.action!=="replace-reference")throw Error("Procedure recovery is retained. Prepare a new revision for further changes.");
        if(writes.some(w=>WB.isDefinitionHistoryPath(w.path))){
          const live=await readVault(this.app,undefined,true);
          await this.runNoteTransaction("Undo: "+plan.summary,WB.planProcedureUndo(live,writes,this.author,new Date().toISOString()));
          return "Undone. The version record is retained and its member IDs stay reserved.";
        }
        let retired=0;
        const reverse=[...writes].reverse().map(w=>{
          let after=w.path===WB.NUMBER_REGISTER_PATH&&numberedPaths.size&&w.after!==null?WB.voidNumbers(w.after,numberedPaths):w.before;
          if(w.before===null&&w.after!==null&&/\.md$/i.test(w.path)&&w.path!==WB.NUMBER_REGISTER_PATH){
            const tombstone=MDSE.retiredNumberedIdentity(w.after);
            if(tombstone){after=tombstone;retired++;}
          }
          return {path:w.path,before:w.after,after};
        });
        await this.runNoteTransaction("Undo: "+plan.summary,reverse);
        return retired?"Undone; "+retired+" retired model identity/identities remain reserved."+(numberedPaths.size?" Issued business numbers remain voided.":""):numberedPaths.size?"Undone; issued business numbers remain voided in the allocation register.":"Undone.";
      });
      return {message:plan.summary,undo};
    });
  }

  /* ---- lifecycle ---- */
  async onload() {
    await this.initPersonalContext();
    const saved = await this.readPersonalSettings("workbench-settings.json");
    this.settings = { defaultFolder: String(saved.defaultFolder || WB.SAVED_DIR), lastFolder: String(saved.lastFolder || ""), popout: !!saved.popout,
      extRoots: extRootsFrom(saved.extRoots), dbOwner: String(saved.dbOwner??""),syncRemote:String(saved.syncRemote??"origin"),syncBranch:String(saved.syncBranch??""),syncSeconds:Number(saved.syncSeconds??60),syncEnabled:saved.syncEnabled===true,syncRoots:String(saved.syncRoots??""),syncExtensions:String(saved.syncExtensions??""), extCacheGb: Number(saved.extCacheGb) > 0 ? Number(saved.extCacheGb) : 2 };
    if(this.personal?.uid){this.settings.dbOwner=this.author;this.settings.syncEnabled=false;}
    this.loadFlowDb();
    this.resetSync();
    this.addCommand({id:"git-collaboration-check",name:"Check Git collaboration status (read-only)",callback:()=>void this.checkSync()});
    this.addSettingTab(new MdseSettingTab(this.app, this));
    this.registerView(PANEL, (leaf: any) => new PanelView(leaf, this));
    this.registerView(EXT_VIEW, (leaf: any) => new ExtPdfView(leaf, this));
    // WKB-088: [p.3](obsidian://mdse-file?sha=…&page=3) opens the file's full view at that page
    this.registerObsidianProtocolHandler?.("mdse-file",async(params:any)=>{
      try{const t=WB.extLinkTarget(params??{});if(!t)throw Error("Invalid document page link");const files=await readVault(this.app,undefined,true),ref=WB.scopedExternalPageRef(files,params??{});if(!ref)throw Error("No unique registered source matches this link; open from the original note");await this.openExtFullView(ref,t.page);}catch(e:any){new obsidian.Notice("MDSE: "+String(e?.message??e),8000);}
    });
    this.addCommand({id:"verify-document-links-local",name:"Verify shared document references on this computer",callback:()=>void this.auditExternalDocuments().catch((e:any)=>new obsidian.Notice(String(e?.message??e),8000))});
    this.registerObsidianProtocolHandler?.("mdse-document",async(params:any)=>{
      try{const files=await readVault(this.app,undefined,true);const ref=params?.root&&params?.file?WB.scopedExternalPageRef(files,params):null;if(!ref)throw Error("No exact registered document matches this link");await this.openVerifiedDocument(ref);}catch(e:any){new obsidian.Notice("MDSE: "+String(e?.message??e),8000);}
    });
    // Legacy table views are retired: tools navigate inside the Workbench panel.
    this.app.workspace.detachLeavesOfType?.(TABLE);
    this.app.workspace.detachLeavesOfType?.("mdse-workflow-tab"); // retire experimental workflow tabs on upgrade
    this.addRibbonIcon("network", "Open MDSE Workbench", () => this.openPanel());
    const noteOpen = (chk: boolean, fn: (f: any) => void): boolean => { const f = this.app.workspace.getActiveFile(); if (!f || f.extension !== "md") return false; if (!chk) fn(f); return true; };
    const lensPick = (placeholder: string, only: (l: string) => boolean, fn: (l: string) => void) => new PickModal(this.app, placeholder, WB.LENSES.filter(([k]) => only(k)), (x: any) => x[1], (x: any) => fn(x[0])).open();
    this.registerMarkdownCodeBlockProcessor?.(WB.EXT_BLOCK, (src: string, el: any, ctx: any) => { this.renderExtBlock(src, el, ctx).catch((e: any) => el.createDiv({ text: "MDSE: " + String(e?.message ?? e) })); });
    this.addCommand({id:"shared-review-query",name:"Review shared database observations",callback:()=>new SharedReviewModal(this.app,this).open()});
    this.addCommand({id:"shared-review-publish",name:"Record shared review observation for current note",checkCallback:(chk:boolean)=>noteOpen(chk,async(f:any)=>{const text=await this.app.vault.read(f), fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1]??"",uid=/^uid:\s*["']?([^"'\s]+)["']?\s*$/m.exec(fm)?.[1];if(!uid){new obsidian.Notice("MDSE: select a governed note with a UID.");return;}new SharedReviewModal(this.app,this,f.path,uid).open();})});
    this.addCommand({ id: "number-register", name: "Review part-number policy and ECO/part register", callback: async () => { await this.ensureIndex(); new NumberingModal(this).open(); } });
    this.addCommand({ id: "scan-documents-vault", name: "Scan drawings and documents — entire vault", callback: () => new DocumentLinkScanModal(this.app, this, "vault").open() });
    this.addCommand({ id: "scan-documents-part", name: "Scan drawings and documents — current part", checkCallback: (chk: boolean) => noteOpen(chk, (f: any) => new DocumentLinkScanModal(this.app, this, "part", f.path).open()) });
    this.addCommand({ id: "scan-documents-eco", name: "Scan drawings and documents — parts in current ECO", checkCallback: (chk: boolean) => noteOpen(chk, (f: any) => new DocumentLinkScanModal(this.app, this, "eco", f.path).open()) });
    this.addCommand({id:"document-inventory-review",name:"Review document fingerprints and duplicates",callback:()=>new DocumentInventoryReviewModal(this.app,this).open()});
    this.addCommand({id:"review-transaction-evidence",name:"Review interrupted engineering transactions",callback:()=>void this.openWorkspaceManagement("transactions").catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    this.addCommand({id:"local-db-recovery",name:"Inspect local database recovery checkpoints",callback:()=>void this.openWorkspaceManagement("drafts").catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    this.addCommand({id:"change-resolution",name:"Resolve import changes (change resolution)",callback:()=>void this.openWorkspaceManagement("changes").catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    this.addCommand({id:"engineering-imports",name:"Engineering imports and reconciliation",callback:()=>void this.openWorkspaceManagement("imports").catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    this.addCommand({id:"engineering-handoff",name:"Prepare engineering handoff manifest",callback:()=>void this.openWorkspaceManagement("handoff").catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    this.addCommand({id:"engineering-work-queue",name:"My engineering work and approval assignments",callback:()=>void this.openWorkspaceManagement("work").catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    this.addCommand({id:"workspace-integrity-holds",name:"Open workspace management and integrity review",callback:()=>void this.openWorkspaceManagement().catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))});
    // D-0210: the managed-copy command is retired; files stay where they are kept and are linked with an mdse-file block
    this.addCommand({ id: "add-drawing", name: "Find and add a drawing to this note…", checkCallback: (chk: boolean) => noteOpen(chk, (f: any) => { void this.attachExternal(f.path, "drawing"); }) });
    this.addCommand({ id: "add-datasheet", name: "Find and add a datasheet to this note…", checkCallback: (chk: boolean) => noteOpen(chk, (f: any) => { void this.attachExternal(f.path, "datasheet"); }) });
    this.addCommand({ id: "open", name: "Open MDSE Workbench", callback: () => this.openPanel() });
    this.addCommand({ id: "open-popout", name: "Open MDSE Workbench in a pop-out window", callback: () => void this.openPanel(true).catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e))) });
    this.addCommand({ id: "edit-canvas-line", name: "Edit the relationship selected on the canvas", checkCallback: (chk: boolean) => {
      const refs = this.canvasSelectionRefs(); if (!refs.length) return false;
      if (!chk) { if (refs.length > 1) new obsidian.Notice("Several lines are selected; editing the first."); this.editRelationship(refs[0]); }
      return true;
    } });
    try { this.registerEvent(this.app.workspace.on("canvas:edge-menu", (menu: any, edge: any) => { const r = edge?.id ? WB.edgeRefOfId(String(edge.id)) : null; if (r) menu.addItem((i: any) => i.setTitle("Edit relationship (MDSE)").setIcon("pencil").onClick(() => this.editRelationship(r))); })); } catch { /* older Obsidian: the command still works */ }
    this.addCommand({id:"index-performance",name:"Review last index performance",callback:async()=>{
      await this.ensureIndex();const m=this.indexMetrics;if(!m){new obsidian.Notice("No completed index measurement");return;}
      new obsidian.Notice("MDSE index: "+m.indexed+" model notes, "+m.parsed+" parsed, "+m.reused+" reused, "+m.skipped+" skipped. Total "+Math.round(m.totalMs)+" ms; parsing/registering "+Math.round(m.parseMs)+" ms; relationship resolution "+Math.round(m.resolveMs)+" ms.",12000);
    }});
    this.addCommand({ id: "refresh", name: "Refresh MDSE Workbench index", callback: async () => { this.files = await readVault(this.app); await this.rebuild(); } });
    this.addCommand({ id: "show-note", name: "Show current note in MDSE Workbench", checkCallback: (chk: boolean) => noteOpen(chk, (f:any) => void this.showEngineeringItem(f.path).catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e)))) });
    this.addCommand({ id: "table", name: "Show MDSE table in Workbench…", callback: () => lensPick("Which table?", (k) => k !== "dashboard" && k !== "note", (l) => this.openTable(l)) });
    this.addCommand({ id: "canvas", name: "Preview canvas from current note", checkCallback: (chk: boolean) => noteOpen(chk, () => lensPick("Which view for the canvas?", WB.lensHasCanvas, (l) => this.openCanvas(l, {}).then((m) => new obsidian.Notice("MDSE: " + m, 8000), (e: any) => new obsidian.Notice("MDSE canvas failed: " + String(e?.message ?? e), 8000)))) });
    this.addCommand({ id: "toggle-cards", name: "Collapse or expand the selected canvas cards", callback: () => this.cardActionOnSelected("toggle").then((m) => new obsidian.Notice("MDSE: " + m, 6000), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)) });
    this.addCommand({ id: "collapse-layer", name: "Collapse one layer under the selected canvas cards", callback: () => this.cardActionOnSelected("collapseLayer").then((m) => new obsidian.Notice("MDSE: " + m, 6000), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)) });
    this.addCommand({ id: "expand-layer", name: "Expand one layer under the selected canvas cards", callback: () => this.cardActionOnSelected("expandLayer").then((m) => new obsidian.Notice("MDSE: " + m, 6000), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)) });
    this.addCommand({ id: "collapse-all", name: "Collapse all layers under the selected canvas cards", callback: () => this.cardActionOnSelected("collapseAll").then((m) => new obsidian.Notice("MDSE: " + m, 6000), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)) });
    this.addCommand({ id: "expand-all", name: "Expand all layers under the selected canvas cards", callback: () => this.cardActionOnSelected("expandAll").then((m) => new obsidian.Notice("MDSE: " + m, 6000), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)) });
    this.addCommand({ id: "save-canvas", name: "Save preview canvas…", checkCallback: (chk: boolean) => { if (!this.targetPreview()) return false; if (!chk) this.saveWithPicker().then((m) => new obsidian.Notice("MDSE: " + m), (e: any) => new obsidian.Notice("MDSE: " + String(e?.message ?? e), 8000)); return true; } });
    this.registerEvent(this.app.workspace.on("file-menu", (menu: any, f: any) => {
      if (f?.extension !== "md") return;
      menu.addItem((i: any) => i.setTitle("Show in MDSE Workbench").setIcon("network").onClick(async () => { await this.showEngineeringItem(f.path).catch((e:unknown)=>new obsidian.Notice(e instanceof Error?e.message:String(e))); }));
      menu.addItem((i: any) => i.setTitle("Open in MDSE workflow…").setIcon("copy-plus").onClick(async () => {
        try {
          await this.ensureIndex();
          if (!this.ix?.notes.has(f.path)) { new obsidian.Notice("MDSE: this file is not a governed model note.", 6000); return; }
          const choices = (["document", "define", "structure", "verify"] as const).map((area) => ({
            area, lens: WB.WORKFLOW_ENTRY_LENS[area], label: area.charAt(0).toUpperCase() + area.slice(1),
          }));
          new PickModal(this.app, "Show note in MDSE workflow", choices, (x: any) => x.label,
            (x: any) => { void this.showWorkflowInPanel(x.area, x.lens, f.path).catch((e: any) =>
              new obsidian.Notice("MDSE: could not open workflow: " + String(e?.message ?? e), 8000)); }).open();
        } catch (e: any) { new obsidian.Notice("MDSE: could not load model index: " + String(e?.message ?? e), 8000); }
      }));
      menu.addItem((i: any) => i.setTitle("Preview MDSE canvas").setIcon("layout-dashboard").onClick(() => { this.selected = f.path; lensPick("Which view for the canvas?", WB.lensHasCanvas, (l) => this.openCanvas(l, {}).then((m) => new obsidian.Notice("MDSE: " + m, 8000), (e: any) => new obsidian.Notice("MDSE canvas failed: " + String(e?.message ?? e), 8000))); }));
    }));
    // Keep the Search/Pick notes destination label synchronized when Canvas tabs change.
    // Avoid rebuilding an active editor form just because another artifact received focus.
    this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf: any) => {
      const previous=this.canvasLeaf;if(leaf?.view?.getViewType?.()==="canvas")this.canvasLeaf=leaf;
      if(previous!==this.canvasLeaf)this.apps.forEach((panel:any)=>{if(!["edit","flow"].includes(panel.lens?.()))panel.refresh?.();});
    }));
    this.registerEvent(this.app.workspace.on("file-open", (f: any) => this.onFileOpen(f)));
    // Opening or closing a canvas does not always change the active leaf; keep the destination label current.
    let shownTarget: string | null = null;
    this.registerEvent(this.app.workspace.on("layout-change", () => {
      const now = this.canvasTarget()?.path ?? null; if (now === shownTarget) return; shownTarget = now;
      this.apps.forEach((panel: any) => { if (!["edit","flow"].includes(panel.lens?.())) panel.refresh?.(); });
    }));
    for (const ev of ["pointerup", "keyup"]) this.registerDomEvent(document, ev, () => setTimeout(() => this.canvasSelection(), 60));
    this.registerInterval(window.setInterval(() => { try { this.canvasSelection(); } catch { /* a canvas internal that moved must never break the plugin */ } }, 300));
    this.registerEvent(this.app.vault.on("modify", (f: any) => { if (f?.path && this.previews.has(f.path)) this.previewChanged(f.path); }));
    this.app.workspace.onLayoutReady(() => {
      // Retain old scratch previews for explicit local cleanup; never sweep other sessions.
      this.app.workspace.detachLeavesOfType?.(OLD_VIEW);                          // the pre-0.6 main-window view
      for (const [ev, fn] of [["modify", (f: any) => this.track(f.path, f)], ["create", (f: any) => this.track(f.path, f)], ["delete", (f: any) => this.track(f.path, null)], ["rename", (f: any, old: string) => { this.track(old, null); this.track(f.path, f); }]] as Array<[string, (f: any, o?: any) => void]>)
        this.registerEvent(this.app.vault.on(ev, fn));
    });
  }
  onunload() { this.indexRebuilder.close(); this.syncEpoch++;this.syncController?.stop();this.syncController=null;this.syncListeners.clear();clearTimeout(this.flowDbTimer); this.saveFlowDb().catch(() => {}); ++this.discoveryEpoch; clearTimeout(this.discoveryTimer); clearTimeout(this.rebuildTimer); clearTimeout(this.drawTimer); }
};
