/* MDSE Bootstrap 0.1.5. Runs when the vault opens, after the person has chosen "Trust author and enable plugins".
 * It cannot grant that trust (Obsidian keeps it outside the vault). What it does once it runs:
 *   1. read .obsidian/plugin-lock.yaml and check each shipped plugin's files against the recorded SHA-256;
 *   2. enable every locked plugin that passes (a plugin that fails stays off and is reported);
 *   3. write the governed settings from the lock into each plugin's data.json (BOO-005);
 *   4. enable the required core plugins and switch off the prohibited ones;
 *   5. when .vault.yaml has no author, ask for a name once, derive the 13-character code (MOD-002), write it and the person note.
 * Pure helpers are exported for tests; the plugin class needs Obsidian. */
"use strict";

function deriveAuthorCode(name) {
  const clean = (s) => s.toLowerCase().replace(/[^a-z]/g, "");
  let first = "", last = "";
  if (name.includes(",")) { const p = name.split(","); last = clean(p[0] || ""); first = clean(p[1] || ""); }
  else { const t = name.trim().split(/\s+/); first = clean(t[0] || ""); last = t.length > 1 ? clean(t[t.length - 1] || "") : ""; }
  return (last + first + "-------------").slice(0, 13);
}

/** Reads the lock written by the base vault: {requiredCorePlugins, disabledCorePlugins, plugins: {id: {version, settings, sha256: {file: hex}}}}. */
function parseLock(text) {
  const out = { requiredCorePlugins: [], disabledCorePlugins: [], plugins: Object.create(null) };
  let cur = null, inHash = false;
  const top = new Set(), fields = new Set(), pluginIds = new Set();
  const safeId = s => /^[A-Za-z0-9][A-Za-z0-9_.-]{0,100}$/.test(s) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s) && !s.endsWith(".");
  const once = (set,key) => { if(set.has(key)) throw Error("Duplicate lock field: "+key);set.add(key); };
  const list = v => {
    if(!/^\[[^\[\]]*\]$/.test(v))throw Error("Invalid core plugin list");
    const a=v.slice(1,-1).split(",").map(s=>s.trim()).filter(Boolean);
    if(a.some(s=>!safeId(s))||new Set(a).size!==a.length)throw Error("Unsafe or duplicate core plugin ID");
    return a;
  };
  for(const raw of text.replace(/\r\n/g,"\n").split("\n")){
    if(/^\s*#/.test(raw)||!raw.trim())continue;
    let m;
    if((m=/^schema:\s*(\d+)$/.exec(raw))&&!cur){once(top,"schema");if(m[1]!=="2")throw Error("Unsupported lock schema");continue;}
    if((m=/^obsidianMinVersion:\s*"([0-9]+\.[0-9]+\.[0-9]+)"$/.exec(raw))&&!cur){once(top,"obsidianMinVersion");out.obsidianMinVersion=m[1];continue;}
    if((m=/^(requiredCorePlugins|disabledCorePlugins):\s*(.*)$/.exec(raw))&&!cur){once(top,m[1]);out[m[1]]=list(m[2]);continue;}
    if(raw==="plugins:"&&!cur){once(top,"plugins");continue;}
    if((m=/^  ([A-Za-z0-9_.-]+):\s*$/.exec(raw))&&top.has("plugins")){
      if(!safeId(m[1]))throw Error("Unsafe plugin ID");once(pluginIds,m[1]);fields.clear();
      cur=out.plugins[m[1]]={version:"",settings:null,sha256:Object.create(null)};inHash=false;continue;
    }
    if(!cur)throw Error("Unrecognized lock field");
    if((m=/^    version:\s*"([^"]+)"\s*$/.exec(raw))){once(fields,"version");if(!/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/.test(m[1]))throw Error("Invalid plugin version");cur.version=m[1];inHash=false;continue;}
    if((m=/^    (source|license):\s*"[^"]*"\s*$/.exec(raw))){once(fields,m[1]);inHash=false;continue;}
    if((m=/^    settings:\s*(.*)$/.exec(raw))){
      once(fields,"settings");inHash=false;
      if(m[1].trim()==="default")cur.settings=null;
      else{const value=JSON.parse(m[1]);if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).some(k=>["__proto__","constructor","prototype"].includes(k)))throw Error("Invalid governed plugin settings");cur.settings=value;}
      continue;
    }
    if(raw==="    sha256:"){once(fields,"sha256");inHash=true;continue;}
    if(inHash&&(m=/^      (main\.js|manifest\.json|styles\.css):\s*([a-f0-9]{64})$/.exec(raw))){once(fields,m[1]);cur.sha256[m[1]]=m[2];continue;}
    throw Error("Unrecognized or malformed plugin-lock entry");
  }
  if(!["schema","obsidianMinVersion","requiredCorePlugins","disabledCorePlugins","plugins"].every(k=>top.has(k))||!Object.keys(out.plugins).length||out.requiredCorePlugins.some(x=>out.disabledCorePlugins.includes(x)))throw Error("Incomplete or contradictory plugin lock");
  for(const [id,e] of Object.entries(out.plugins))if(!e.version||Object.keys(e.sha256).length!==3)throw Error("Incomplete locked plugin: "+id);
  return out;
}

/** BuildBaseVault injects the exact shared TS deployment reader and its
 * dependencies as a private JS closure. An unbundled source file cannot
 * perform repair. Never maintain a second journal interpretation here. */
const bootstrapDeploymentReader = /* MDSE_SHARED_DEPLOYMENT_READER */ null;

async function inspectBootstrapDeployment(a){
  if(!bootstrapDeploymentReader)throw Error("Shared deployment reader missing; install a complete locked release");
  const root=".mdse/deployment-journal";
  if(!await a.exists(root))return {holds:[],reviewed:[],authorizesWrite:false};
  const entries=await a.list(root);
  if(entries.folders.length||entries.files.length>2000)throw Error("Deployment journal inventory held");
  const paths=new Set(),names=[];
  for(const p of entries.files){
    const m=/^\.mdse\/deployment-journal\/(TX-\d+-[a-f0-9]{16})\.(intent|receipt|resolution)\.json$/.exec(p);
    if(!m||paths.has(p))throw Error("Unexpected deployment journal record");
    paths.add(p);names.push(p.slice(root.length+1));
  }
  const read=async p=>{
    const exists=await a.exists(p);
    if(!paths.has(p)){if(exists)throw Error("Deployment journal changed during inspection");return null;}
    if(!exists)throw Error("Deployment journal changed during inspection");
    const st=await a.stat(p);
    if(!st||st.type!=="file"||st.size>bootstrapDeploymentReader.limit)throw Error("Unsafe deployment journal record");
    const raw=await a.read(p);
    if(typeof raw!=="string"||new TextEncoder().encode(raw).length>bootstrapDeploymentReader.limit)throw Error("Unsafe deployment journal content");
    return raw;
  };
  const holds=await bootstrapDeploymentReader.inspect({list:async()=>names,read});
  const again=await a.list(root);
  if(again.folders.length||JSON.stringify([...again.files].sort())!==JSON.stringify([...paths].sort()))throw Error("Deployment journal changed during inspection");
  const reviewed=names.filter(n=>n.endsWith(".resolution.json")).map(n=>n.slice(0,-".resolution.json".length)).filter(id=>!holds.some(h=>h.id===id));
  return {holds,reviewed,authorizesWrite:false};
}

async function assertBootstrapWritable(a){
  for(const p of [".mdse-workspace.json",".git",".mdse/workspace-coordination.json",".mdse/workspace-lease.json",".mdse/enrollment-journal"])
    if(await a.exists(p))throw Error("Managed or occupied workspace: Bootstrap repair blocked; read-only release verification remains available");
  const result=await inspectBootstrapDeployment(a);
  if(result.holds.length)throw Error("Unresolved deployment evidence: "+result.holds.slice(0,5).map(h=>h.id+" "+h.detail).join("; "));
  if(result.reviewed.length)throw Error("Reviewed deployment evidence verified; separate coordinated repair/activation approval required. No automatic activation.");
}

function bootstrapPersonPath(name){
  if(!name||name.length>120||name.startsWith(".")||name.endsWith(".")||name.endsWith(" ")||/[\\\/<>:"|?*\x00-\x1f\x7f]/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name))throw Error("Unsafe person note filename");
  return "99_System/04_People/"+name+".md";
}

async function sha256Hex(bytes) {
  const d = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const norm = (s) => s.replace(/\r\n/g, "\n");
const encode = (s) => new TextEncoder().encode(s);

/** Compare each locked file with the lock. Text is normalised to LF before hashing, as the lock was written. */
async function verifyPlugin(readText, id, entry) {
  const bad = [];
  for (const [file, want] of Object.entries(entry.sha256)) {
    let text = null; try { text = await readText(`.obsidian/plugins/${id}/${file}`); } catch (_) { /* missing */ }
    if (text === null || text === undefined) { bad.push(`${file} missing`); continue; }
    if ((await sha256Hex(encode(norm(text)))) !== want) bad.push(`${file} differs`);
  }
  if(!bad.length){
    try{const m=JSON.parse(await readText(`.obsidian/plugins/${id}/manifest.json`));if(m.id!==id||m.version!==entry.version)bad.push("manifest identity/version differs");}
    catch(_){bad.push("manifest unreadable");}
  }
  return bad;
}

/** Governed keys win; the person's other keys stay (BOO-005). Returns the merged object and whether anything changed. */
function mergeGoverned(current, governed) {
  const next = { ...(current || {}) }; let changed = false;
  for (const [k, v] of Object.entries(governed || {})) if (JSON.stringify(next[k]) !== JSON.stringify(v)) { next[k] = v; changed = true; }
  return { next, changed };
}

function personNote(name, code, tz) {
  return `---\nname: ${JSON.stringify(name)}\nauthorCode: ${code}\ntimezone: ${tz}\npreviousCodes: []\neaNames: []\ntags: [person]\n---\n# ${name}\n`;
}

if (typeof module !== "undefined") module.exports = { deriveAuthorCode, parseLock, verifyPlugin, mergeGoverned, personNote, sha256Hex, assertBootstrapWritable, inspectBootstrapDeployment, bootstrapPersonPath };

let obsidian = null; try { obsidian = require("obsidian"); } catch (_) { /* tests run without Obsidian */ }
if (obsidian) {
  const { Plugin, Notice, Modal, Setting } = obsidian;
  class NameModal extends Modal {
    constructor(app, done) { super(app); this.done = done; this.value = ""; }
    onOpen() {
      const { contentEl } = this; contentEl.addClass("mdse-bs-modal");
      contentEl.createEl("h2", { text: "Who is working in this vault?" });
      contentEl.createEl("p", { text: "Your full name sets your author code. It is written into every new note's uid. You enter it once." });
      const preview = contentEl.createEl("p"); const err = contentEl.createEl("p", { cls: "mdse-bs-bad" });
      const show = () => { preview.empty(); preview.appendText("Author code: "); preview.createEl("code", { text: this.value.trim() ? deriveAuthorCode(this.value) : "(enter a name)" }); };
      show();
      new Setting(contentEl).setName("Full name").setDesc("First and last name, for example Spencer Skelly.").addText((t) => { t.setPlaceholder("First Last").onChange((v) => { this.value = v; show(); }); setTimeout(() => t.inputEl.focus(), 50); });
      new Setting(contentEl).addButton((b) => b.setButtonText("Save").setCta().onClick(() => {
        const n = this.value.trim(); if (!/[A-Za-z]/.test(n) || n.split(/\s+/).length < 2 && !n.includes(",")) { err.setText("Enter a first and last name."); return; }
        this.done(n); this.close();
      }));
    }
    onClose() { this.contentEl.empty(); }
  }

  class PersonalUsersModal extends Modal {
    constructor(app,plugin){super(app);this.plugin=plugin;this.closed=false;this.busy=false;}
    onClose(){this.closed=true;this.contentEl.empty();}
    async onOpen(){
      const el=this.contentEl,a=this.app.vault.adapter,api=bootstrapDeploymentReader;
      this.closed=false;el.empty();el.createEl("h2",{text:"MDSE — Users"});
      const msg=el.createEl("p",{text:"Reading the registered users…"});
      try{
        if(!api||!api.personalProfileUid(await a.read(".vault.yaml")))throw Error("This vault is not recorded as a SharePoint vault (collaboration: sharepoint in .vault.yaml); registered users apply to SharePoint vaults only (D-0203).");
        const path=require("path"),os=require("os"),base=process.env.LOCALAPPDATA||path.join(os.homedir(),".local","share"),fs=require("fs");
        const host=this.plugin.registrationHost();if(this.closed)return;
        msg.setText("Select your own registered name, or register one person at a time. This is author attribution, not authentication. Wait for SharePoint synchronization before the next registration.");
        const list=el.createDiv(),status=el.createEl("p"),name=el.createEl("input",{type:"text",placeholder:"First Last"}),preview=el.createEl("p");
        const fill=async()=>{
          const rows=await api.readPersonalRegistry(a);if(this.closed)return;list.empty();
          for(const p of rows){const b=list.createEl("button",{text:p.name+" · "+p.code});b.onclick=()=>{if(this.busy)return;name.value=p.name;name.dispatchEvent(new Event("input"));};}
          if(!rows.length)list.createEl("p",{text:"No registered users yet."});
        };
        const check=el.createEl("label"),confirmed=check.createEl("input",{type:"checkbox"});check.appendText(" I have coordinated registration with the administrator; no other user is registering and synchronization is current.");
        const registerOnlyLabel=el.createEl("label"),registerOnly=registerOnlyLabel.createEl("input",{type:"checkbox"});registerOnlyLabel.appendText(" Register only (do not change my personal identity)");
        const btn=el.createEl("button",{text:"Review registration or select user"});let pending=null;
        name.oninput=()=>{pending=null;btn.setText("Review registration or select user");preview.setText("Proposed new code: "+(name.value.trim()?deriveAuthorCode(name.value):"—"));};
        btn.onclick=async()=>{
          if(this.busy||this.closed)return;this.busy=true;btn.disabled=true;name.disabled=true;
          try{
            if(!pending){
              pending=api.planPersonalRegistration(await host.readMarker(),await host.entries(),{name:name.value,code:deriveAuthorCode(name.value),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"});
              preview.setText((pending.kind==="existing"?"Existing registered user: ":"New person note: ")+pending.person.name+" · "+pending.person.code);
              btn.setText(pending.kind==="existing"?"Confirm my identity":"Register and select my identity");return;
            }
            const plan=pending;pending=null;
            const local=await api.readPersonalDesktop(a,fs,path,base);
            if(!registerOnly.checked&&local.author&&local.author!==plan.person.code)throw Error("Different identity already selected on this PC; choose Register only to add another person");
            if(plan.kind==="create"&&!confirmed.checked)throw Error("Confirm coordinated registration first");
            if(plan.kind==="create")await api.applyPersonalRegistration(host,plan);
            else {const fresh=api.planPersonalRegistration(await host.readMarker(),await host.entries(),plan.input);if(JSON.stringify(fresh)!==JSON.stringify(plan))throw Error("Registry changed; review again");}
            if(registerOnly.checked){status.setText("Registered "+plan.person.name+" · "+plan.person.code+". Personal identity unchanged. Wait for synchronization.");await fill();return;}
            const identity=await api.selectPersonalDesktop(a,fs,path,base,plan.person.name);
            status.setText("Selected "+identity.name+" · "+identity.code+". Restart Obsidian before editing.");
            await fill();new Notice("MDSE author selected. Restart Obsidian before editing.",10000);
          }catch(e){pending=null;status.setText("Held: "+(e.message||e));}
          finally{if(!pending)btn.setText("Review registration or select user");this.busy=false;btn.disabled=false;name.disabled=false;}
        };
        await fill();
      }catch(e){if(!this.closed)msg.setText("Held: "+(e.message||e));}
    }
  }
  class ToolsetStatusModal extends Modal {
    constructor(app,plugin){super(app);this.plugin=plugin;this.closed=false;}
    async onOpen(){
      this.closed=false;const el=this.contentEl;el.empty();el.createEl("h2",{text:"MDSE toolset status"});
      el.createEl("p",{text:"Installed files, locked versions and activation status. A running plugin is not attested by its manifest. No update or restart is performed here."});
      const refresh=el.createEl("button",{text:"Refresh installed toolset"}),body=el.createDiv();
      const load=async()=>{refresh.disabled=true;body.empty();body.createEl("p",{text:"Inspecting locked release…"});
        try{const s=await this.plugin.inspectToolset();if(this.closed)return;body.empty();
          body.createEl("p",{text:"Vault release: "+s.release+" · Obsidian minimum "+s.minimum+" · "+(s.compatible?"minimum met":"version review required")});
          const table=body.createEl("table"),header=table.createEl("thead").createEl("tr");
          for(const t of ["Plugin","Locked","Disk","Enabled / loaded","Files"])header.createEl("th",{text:t});
          const rows=table.createEl("tbody");for(const r of s.rows){const tr=rows.createEl("tr");for(const t of [r.id,r.locked,r.installed,r.enabled+" / "+r.loaded,r.bad.length?r.bad.join("; "):"matches lock"])tr.createEl("td",{text:t});}
          body.createEl("p",{text:s.deployment});body.createEl("p",{text:s.core});
          body.createEl("p",{text:"For updates, obtain the approved complete build, save local drafts/runs, close Obsidian, then use the offline deployment preview and apply command. Activation is a second explicit preview/apply. Reopen and inspect the installed set. See docs/TOOLSET_DEPLOYMENT.md."});
          body.createEl("p",{text:"Available release versions are compared against an explicitly supplied approved build, not a remote latest-version feed."});
        }catch(e){if(!this.closed){body.empty();body.createEl("p",{text:"Inspection held: "+(e instanceof Error?e.message:String(e))});}}
        finally{if(!this.closed)refresh.disabled=false;}};
      refresh.onclick=load;await load();
    }
    onClose(){this.closed=true;this.contentEl.empty();}
  }
  module.exports = class MdseBootstrap extends Plugin {
    async onload() {
      this.unloaded = false; this.running = false;
      this.addCommand({id:"personal-author",name:"Select my registered SharePoint author",callback:async()=>{try{
        if(!bootstrapDeploymentReader)throw Error("Use the bundled Bootstrap from the approved build");
        const a=this.app.vault.adapter,uid=bootstrapDeploymentReader.personalProfileUid(await a.read(".vault.yaml"));if(!uid)throw Error("This vault is not recorded as a SharePoint vault; registered authors apply to SharePoint vaults only (D-0203)");
        const name=await new Promise(res=>{const mo=new NameModal(this.app,res);mo.onClose=()=>{mo.contentEl.empty();res(null);};mo.open();});
        if(!name)return;
        const path=require("path"),os=require("os"),base=process.env.LOCALAPPDATA||path.join(os.homedir(),".local","share");
        const identity=await bootstrapDeploymentReader.selectPersonalDesktop(a,require("fs"),path,base,name);
        new Notice("MDSE personal author: "+identity.name+" · "+identity.code+". Restart Obsidian before editing.",15000);
      }catch(e){new Notice("Personal identity held: "+(e.message||e),15000);}}});
      this.addCommand({id:"users",name:"Manage SharePoint users",callback:()=>this.openPersonalUsers()});
      this.addCommand({id:"toolset-status",name:"Toolset versions and activation status",callback:()=>new ToolsetStatusModal(this.app,this).open()});
      this.addCommand({ id: "check-vault", name: "Check and repair this vault", callback: () => this.run(true) });
      this.addCommand({ id: "inspect-release", name: "Inspect locked release (read-only)", callback: () => this.run(true,true) });
      this.app.workspace.onLayoutReady(() => { setTimeout(() => { if (!this.unloaded) this.run(false,true); }, 1500); });
    }
    onunload() { this.unloaded = true; }
    openPersonalUsers(){new PersonalUsersModal(this.app,this).open();}
    registrationHost(){
      const a=this.app.vault.adapter,app=this.app,read=async p=>(await a.exists(p))?a.read(p):null;
      return {
        readMarker:()=>read(".vault.yaml"),read,
        entries:async()=>{
          const dir="99_System/04_People";if(!await a.exists(dir))return [];
          const listing=await a.list(dir),out=[];
          for(const p of listing.files)out.push([p,p.endsWith(".md")?await a.read(p):null]);
          for(const p of listing.folders)out.push([p,null]);return out;
        },
        guard:async()=>{
          if(typeof a.getBasePath!=="function")throw Error("Desktop Obsidian required");
          for(const p of [".git",".mdse-workspace.json",".mdse/workspace-coordination.json",".mdse/workspace-lease.json",".mdse/enrollment-journal"])if(await a.exists(p))throw Error("Managed or occupied workspace: registration held");
          const marker=await read(".vault.yaml");if(!bootstrapDeploymentReader.personalProfileUid(marker))throw Error("Registration applies to SharePoint vaults only (D-0203)");
          const wb=app.plugins?.plugins?.["mdse-workbench"];if(typeof wb?.reviewWorkspaceHolds!=="function")throw Error("Enable matching Workbench to inspect journal holds");
          const report=await wb.reviewWorkspaceHolds();if(report.holds.length)throw Error("Resolve workspace journal holds before registration");
        },
        create:async(p,text)=>{
          const dir="99_System/04_People";
          if(!await a.exists(dir)){if(!await a.exists("99_System"))throw Error("Vault system folder missing");await app.vault.createFolder(dir);}
          if(await a.exists(p))throw Error("Person note appeared; preserve it");
          await app.vault.create(p,text);
        }
      };
    }
    async readText(p) { const a = this.app.vault.adapter; return (await a.exists(p)) ? a.read(p) : null; }
    async inspectToolset(){
      const a=this.app.vault.adapter,raw=await this.readText(".obsidian/plugin-lock.yaml");if(raw===null)throw Error("Plugin lock missing");
      const lock=parseLock(raw),yaml=await this.readText(".vault.yaml"),release=/^mdse_release:\\s*(\\S+)\\s*$/m.exec(yaml??"")?.[1]??"unknown";
      const rows=[];for(const [id,entry] of Object.entries(lock.plugins)){
        let installed="missing";try{const raw=await this.readText(".obsidian/plugins/"+id+"/manifest.json");if(raw!==null){const m=JSON.parse(raw);installed=m.id===id?String(m.version):"identity differs";}}catch{installed="unreadable";}
        rows.push({id,locked:entry.version,installed,enabled:this.app.plugins.enabledPlugins.has(id)?"enabled":"disabled",loaded:String(this.app.plugins.plugins?.[id]?.manifest?.version??"not observed"),bad:await verifyPlugin(p=>this.readText(p),id,entry)});
      }
      let deployment;try{const e=await inspectBootstrapDeployment(a);deployment=e.holds.length?e.holds.length+" deployment holds; do not activate":e.reviewed.length+" reviewed deployments; no unresolved deployment journal observed";}catch(e){deployment="Deployment inspection held: "+(e instanceof Error?e.message:String(e));}
      const core=this.app.internalPlugins,needed=lock.requiredCorePlugins.filter(id=>!core?.getEnabledPluginById?.(id)),prohibited=lock.disabledCorePlugins.filter(id=>core?.getEnabledPluginById?.(id));
      if(await this.readText(".obsidian/plugin-lock.yaml")!==raw)throw Error("Lock changed during inspection");
      return {release,minimum:lock.obsidianMinVersion,compatible:!!obsidian.requireApiVersion?.(lock.obsidianMinVersion),rows,deployment,core:"Required core plugins not observed: "+(needed.join(", ")||"none")+"; prohibited core plugins enabled: "+(prohibited.join(", ")||"none")};
    }
    async run(manual,readOnly=false) {
      if(this.running)return;this.running=true;
      const report=[];
      try{
        const a=this.app.vault.adapter,lockText=await this.readText(".obsidian/plugin-lock.yaml");
        if(lockText===null)throw Error("Plugin lock missing");
        const lock=parseLock(lockText),plugins=this.app.plugins;
        if(!lock.plugins[this.manifest.id])throw Error("Bootstrap missing from lock");
        if(obsidian.requireApiVersion&&!obsidian.requireApiVersion(lock.obsidianMinVersion))throw Error("Obsidian version below locked minimum");
        // Verify the entire locked set (including Bootstrap) before ANY repair.
        for(const [id,entry] of Object.entries(lock.plugins)){
          const bad=await verifyPlugin(p=>this.readText(p),id,entry);
          if(bad.length)report.push(id+": "+bad.join(", "));
        }
        if(report.length)throw Error("Release verification failed; no repair performed. Existing enabled state unchanged.");
        if(readOnly){
          report.push("Locked plugin files verified; no repair performed.");
          const evidence=await inspectBootstrapDeployment(a);
          if(evidence.holds.length)report.push("Deployment integrity held: "+evidence.holds.slice(0,5).map(h=>h.id+" "+h.detail).join("; "));
          else report.push("No unresolved deployment records observed.");
          if(evidence.reviewed.length)report.push("Reviewed historical deployments: "+evidence.reviewed.length+"; separate coordinated repair/activation approval required.");
          return;
        }
        await assertBootstrapWritable(a);
        const settings=[];
        for(const [id,entry] of Object.entries(lock.plugins)){
          if(!entry.settings)continue;
          const path=".obsidian/plugins/"+id+"/data.json",before=await this.readText(path);
          let cur={};
          if(before!==null){
            try{cur=JSON.parse(before);}catch(_){throw Error("Malformed plugin settings preserved: "+path);}
            if(!cur||typeof cur!=="object"||Array.isArray(cur))throw Error("Malformed plugin settings preserved: "+path);
          }
          const m=mergeGoverned(cur,entry.settings);
          if(m.changed)settings.push({path,before,after:JSON.stringify(m.next,null,2)+"\n",id});
        }
        const guard=async()=>{
          if(this.unloaded)throw Error("Bootstrap unloaded");
          await assertBootstrapWritable(a);
          if(await this.readText(".obsidian/plugin-lock.yaml")!==lockText)throw Error("Plugin lock changed; inspect again");
        };
        for(const s of settings){
          await guard();
          if(await this.readText(s.path)!==s.before)throw Error("Plugin settings changed; preserve current content: "+s.path);
          await a.write(s.path,s.after);
          if(await this.readText(s.path)!==s.after)throw Error("Plugin settings readback failed: "+s.path);
          report.push(s.id+": settings updated"+(plugins.enabledPlugins.has(s.id)?"; reload only after review":""));
        }
        for(const [id,entry] of Object.entries(lock.plugins)){
          // Offline first: verify and retain the locked Git payload, but never
          // activate it automatically in an unenrolled vault. Managed activation
          // is separately coordinated and assertBootstrapWritable already holds it.
          if(id===this.manifest.id||id==="obsidian-git"||plugins.enabledPlugins.has(id))continue;
          await guard();
          if((await verifyPlugin(p=>this.readText(p),id,entry)).length)throw Error("Locked plugin changed before activation: "+id);
          await plugins.enablePluginAndSave(id);
          if(!plugins.enabledPlugins.has(id))throw Error("Plugin activation not verified: "+id);
          report.push(id+": enabled");
        }
        const core=this.app.internalPlugins;
        if(core&&core.getPluginById){
          for(const id of lock.requiredCorePlugins){
            if(core.getPluginById(id)&&!core.getEnabledPluginById(id)){await guard();await core.enablePlugin(id);if(!core.getEnabledPluginById(id))throw Error("Core activation not verified: "+id);report.push("core "+id+": enabled");}
          }
          for(const id of lock.disabledCorePlugins){
            if(core.getEnabledPluginById(id)){await guard();await core.disablePlugin(id);if(core.getEnabledPluginById(id))throw Error("Core disable not verified: "+id);report.push("core "+id+": turned off");}
          }
        }
        await guard();await this.ensureAuthor(guard);
      }catch(e){report.push("held: "+(e instanceof Error?e.message:String(e)));}
      finally{
        this.running=false;
        if(report.length)new Notice("MDSE Bootstrap\n"+report.join("\n"),15000);
        else if(manual)new Notice("MDSE Bootstrap: everything is in order.");
      }
    }
    async ensureAuthor(guard=()=>assertBootstrapWritable(this.app.vault.adapter)) {
      const y = await this.readText(".vault.yaml"); if (y === null) return;
      if(bootstrapDeploymentReader&&bootstrapDeploymentReader.personalProfileUid(y)){new Notice("SharePoint vault: choose your registered author with Manage SharePoint users; the shared author line is not changed.");return;}
      const m = /^author:\s*(\S*)\s*$/m.exec(y);
      if (m && m[1] && m[1] !== "UNINITIALIZED") return;
      const name = await new Promise((res) => { const mo = new NameModal(this.app, res); mo.onClose = () => { mo.contentEl.empty(); res(null); }; mo.open(); });
      if (!name) return;
      const code=deriveAuthorCode(name),a=this.app.vault.adapter,p=bootstrapPersonPath(name),dir="99_System/04_People";
      await guard();
      if(await this.readText(".vault.yaml")!==y)throw Error("Vault identity changed during author prompt; preserve it");
      const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"America/Los_Angeles",person=personNote(name,code,tz);
      const previous=await this.readText(p);
      if(previous!==null&&!previous.split(/\r?\n/).includes("authorCode: "+code))throw Error("Existing person note conflicts; preserve it");
      if(previous===null){
        if(!await a.exists(dir))await a.mkdir(dir);
        await guard();if(await this.readText(p)!==null)throw Error("Person note appeared; inspect");
        await a.write(p,person);
        if(await this.readText(p)!==person)throw Error("Person note readback failed");
      }
      await guard();
      if(await this.readText(".vault.yaml")!==y)throw Error("Vault identity changed; preserve person note for review");
      const next=m?y.replace(/^author:.*$/m,"author: "+code):y.replace(/\n?$/,"\nauthor: "+code+"\n");
      await a.write(".vault.yaml",next);
      if(await this.readText(".vault.yaml")!==next)throw Error("Vault identity readback failed");
      new Notice("MDSE: author code "+code+" saved.");
    }
  };
}
