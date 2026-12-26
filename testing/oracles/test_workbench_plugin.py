"""Run the built Obsidian plugin (tools/workbench/dist/plugin/main.js) in a real Chromium against a fake Obsidian API.

This is not real Obsidian: it proves the plugin's own code (view, commands, canvas writer) works against the API surface it
uses, so a failure inside real Obsidian points at the API fake, not at the plugin logic. See tools/workbench/README.md."""
import json, pathlib, unittest

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None

ROOT = pathlib.Path(__file__).resolve().parents[2]
MAIN = ROOT / "tools/workbench/dist/plugin/main.js"
FIX = ROOT / "testing/fixtures/golden-charger"
EXAMPLE = ROOT / "tools/workbench/test/fixtures/ExampleDispenser.md"
PCE_PATH = "00 Product Definition/Demo/ExampleDispenser/ExampleDispenser.md"

FAKE = r"""
window.__files = {}; window.__dirs = {}; window.__notices = []; window.__opened = []; window.__cmds = {}; window.__menu = 0; window.__data = null; window.__ev = {}; window.__where = []; window.__active = null; window.__evs = {}; let views = {};
class ItemView { constructor(leaf) { this.leaf = leaf; this.app = window.__app; this.contentEl = deco(document.createElement('div')); document.body.append(this.contentEl); } }
class Plugin { constructor(app) { this.app = app; } addCommand(c) { window.__cmds[c.id] = c; } registerView(t, f) { views[t] = f; } addRibbonIcon() {} registerEvent(e) { return e; } registerDomEvent(el, ev, fn) { el.addEventListener(ev, fn); } registerInterval(id) { return id; } addSettingTab(t) { window.__tab = t; } async loadData() { return window.__data; } async saveData(d) { window.__data = JSON.parse(JSON.stringify(d)); } }
class PluginSettingTab { constructor(app, plugin) { this.app = app; this.containerEl = document.createElement('div'); this.containerEl.empty = function () { this.replaceChildren(); }; } }
const deco = (e) => { e.empty = function () { this.replaceChildren(); }; e.setText = function (t) { this.textContent = t; }; e.createEl = function (tag, o = {}) { const c = deco(document.createElement(tag)); if (o.text) c.textContent = o.text; if (o.cls) c.className = o.cls; if (o.type) c.type = o.type; if (o.value !== undefined) c.value = o.value; if (o.placeholder) c.placeholder = o.placeholder; this.append(c); return c; }; e.createDiv = function (o = {}) { return this.createEl('div', o); }; return e; };
class Setting { constructor(el) { this.el = el; this.name = ''; } setName(n) { this.name = n; return this; } setDesc() { return this; }
  addText(f) { const inp = document.createElement('input'); inp.setAttribute('aria-label', this.name); this.el.append(inp); const api = { setPlaceholder() { return api; }, setValue(v) { inp.value = v; return api; }, onChange(cb) { inp.oncb = cb; inp.addEventListener('input', () => cb(inp.value)); return api; } }; f(api); return this; }
  addDropdown(f) { const sel = document.createElement('select'); sel.setAttribute('aria-label', this.name); this.el.append(sel); const api = { addOption(v, l) { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.append(o); return api; }, setValue(v) { sel.value = v; return api; }, onChange(cb) { sel.addEventListener('change', () => cb(sel.value)); return api; } }; f(api); return this; } }
class Modal { constructor(app) { this.app = app; this.contentEl = deco(document.createElement('div')); this.contentEl.className = 'fake-modal'; document.body.append(this.contentEl); } open() { window.__relate = this; this.onOpen(); } close() { this.onClose && this.onClose(); this.contentEl.remove(); } }
class FuzzySuggestModal { constructor(app) {} setPlaceholder() {} open() { window.__modal = this; } close() { this.onClose && this.onClose(); } }
class Notice { constructor(m) { if (typeof m === 'string') window.__notices.push(m); else { window.__notices.push(m.textContent); const d = document.createElement('div'); d.className = 'fake-notice'; d.append(m); document.body.append(d); } } }
const isDir = (p) => p in window.__dirs;
const exists = (p) => p in window.__notes || p in window.__files || isDir(p);
const fileOf = (path) => isDir(path) ? { path, children: Object.keys(window.__files).filter((f) => f.slice(0, f.lastIndexOf('/')) === path).map((f) => ({ path: f, name: f.split('/').pop(), extension: f.split('.').pop() })) } : { path, extension: path.split('.').pop() };
const read = (f) => window.__notes[f.path] ?? window.__files[f.path];
const mk = (kind) => ({ kind, view: null, getRoot() { return kind === 'right' ? window.__app.workspace.rightSplit : kind === 'popout' ? { popout: true } : window.__app.workspace.rootSplit; }, detach() { for (const k of ['right', 'main', 'popout']) leaves[k] = leaves[k].filter((x) => x !== this); }, async setViewState(s) { this.view = views[s.type](this); this.type = s.type; if (this.view.setState) await this.view.setState(s.state || {}, {}); await this.view.onOpen(); }, async openFile(f) { window.__opened.push([kind, f.path]); } });
const leaves = { right: [], main: [], popout: [] };
const rootLeaf = mk('main');
window.__app = {
  vault: {
    getMarkdownFiles: () => Object.keys(window.__notes).map(fileOf),
    cachedRead: async (f) => read(f), read: async (f) => read(f),
    getAbstractFileByPath: (p) => exists(p) ? fileOf(p) : null,
    getAllLoadedFiles: () => [{ path: '/', children: [] }, ...Object.keys(window.__dirs).map((p) => ({ path: p, children: [] })), ...Object.keys(window.__files).map((p) => ({ path: p }))],
    createFolder: async (p) => { window.__dirs[p] = 1; },
    create: async (p, t) => { if (p in window.__files || p in window.__notes) throw new Error('exists ' + p); if (p.endsWith('.md')) window.__notes[p] = t; else window.__files[p] = t; return fileOf(p); },
    adapter: { read: async (p) => { if (p in window.__notes) return window.__notes[p]; if (p in window.__files) return window.__files[p]; throw new Error('missing ' + p); },
      exists: async (p) => p in (window.__bin ||= {}) || exists(p), mkdir: async (p) => { window.__dirs[p] = 1; },
      readBinary: async (p) => { if (p in (window.__bin ||= {})) return window.__bin[p]; throw new Error('missing ' + p); },
      writeBinary: async (p, b) => { (window.__bin ||= {})[p] = b; } },
    modify: async (f, t) => { window.__files[f.path] = t; },
    process: async (f, fn) => { const cur = read(f); const next = fn(cur); if (f.path in window.__notes) window.__notes[f.path] = next; else window.__files[f.path] = next; return next; },
    delete: async (f) => { delete window.__files[f.path]; delete window.__notes[f.path]; },
    on: (ev, fn) => { window.__ev['vault:' + ev] = fn; (window.__evs['vault:' + ev] ||= []).push(fn); return {}; },
  },
  workspace: {
    rootSplit: {}, rightSplit: {}, leftSplit: {}, getMostRecentLeaf: () => rootLeaf, setActiveLeaf() {},
    getLeaf: () => { const l = mk('main'); leaves.main.push(l); return l; },
    getRightLeaf: () => { const l = mk('right'); leaves.right.push(l); return l; },
    openPopoutLeaf: () => { const l = mk('popout'); leaves.popout.push(l); return l; },
    getLeavesOfType: (t) => t === 'canvas' ? window.__opened.filter((o) => o[1].endsWith('.canvas') && o[1] in window.__files).map((o) => ({ view: { file: { path: o[1] }, getViewType: () => 'canvas', containerEl: { isConnected: true } } })) : [...leaves.right, ...leaves.main, ...leaves.popout].filter((l) => l.type === t),
    detachLeavesOfType: (t) => { window.__detached = t; }, revealLeaf() {}, onLayoutReady: (cb) => cb(),
    on: (ev, fn) => { if (ev === 'file-menu') window.__menu++; window.__ev[ev] = fn; return {}; },
    openLinkText: async () => {}, getActiveFile: () => window.__active ? fileOf(window.__active) : null,
  },
};
window.__leaves = leaves;
window.__run = async (code) => { const module = { exports: {} }; const O = { ItemView, Plugin, PluginSettingTab, Setting, FuzzySuggestModal, Modal, Notice }; new Function('module', 'require', code)(module, (id) => id === 'obsidian' ? O : (window.__hostModules?.[id] ?? {})); const P = module.exports; window.__plugin = new P(window.__app); await window.__plugin.onload(); };
undefined;
"""




def enter_model_tools(pg, area="document"):
    """New panel starts at My work; enter model exploration via the top bar."""
    pg.get_by_role("button", name="My work", exact=True).wait_for(state="visible")
    pg.locator('button[aria-pressed="true"]', has_text="My work").wait_for(state="visible")
    pg.select_option("select[aria-label='Work type']", area)
    pg.locator("details.model-context > summary").click()
    pg.locator("details.model-context[open] header").wait_for(state="visible")


def start_flow(pg, flow):
    pg.select_option("select[aria-label='Choose a flow']", flow)
    pg.get_by_role("button", name="Start work", exact=True).click()
    pg.locator(".mdfl").wait_for(state="visible")


@unittest.skipIf(sync_playwright is None or not MAIN.exists(), "playwright or built plugin unavailable")
class WorkbenchPlugin(unittest.TestCase):
    def test_panel_can_open_in_a_pop_out_window_by_command_or_setting(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md")}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            self.assertIn("open-popout", set(pg.evaluate("Object.keys(window.__cmds)")))
            pg.evaluate("window.__cmds['open-popout'].callback()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            self.assertEqual(pg.evaluate("[window.__leaves.popout.length, window.__leaves.right.length]"), [1, 0])
            self.assertFalse(pg.evaluate("window.__plugin.settings.popout"), "the command does not change the setting")
            # a panel restored in the sidebar is moved to a window, not reused
            pg.evaluate("window.__plugin.settings.popout = false; window.__leaves.popout.length = 0; window.__plugin.openPanel()")
            pg.wait_for_function("window.__leaves.right.length === 1")
            pg.evaluate("window.__cmds['open-popout'].callback()")
            pg.wait_for_function("window.__leaves.popout.length === 1")
            self.assertEqual(pg.evaluate("window.__leaves.right.length"), 0, "sidebar copy removed")
            b.close()
        self.assertEqual(errors, [])

    def test_right_panel_follows_note_and_opens_table_and_canvas_in_main_window(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md")}
        notes[PCE_PATH] = EXAMPLE.read_text()
        ISSUE = "10_Model/Issue Bad pin.md"
        notes[ISSUE] = "---\ntype: Issue\nid: ISS-1\nuid: uISS1\nstatus: Open\n---\n# Bad pin\n\n> [!flagNote] Check pin\n> Source: review.\n"
        errors = []
        OLD_PREVIEW = "99_System/22_Views/Workbench Preview 1.canvas"
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("p => { window.__files[p] = '{}'; window.__dirs['99_System/22_Views'] = 1; }", OLD_PREVIEW)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            self.assertEqual(pg.evaluate("p => window.__files[p]", OLD_PREVIEW), "{}", "startup never sweeps another session")
            result = pg.evaluate("async p => { try { await window.__plugin.editTarget({path:p,leaf:null}, () => 'changed'); return 'unexpected success'; } catch(e) { return e.message; } }", OLD_PREVIEW)
            self.assertIn("another session", result)
            self.assertEqual(pg.evaluate("p => window.__files[p]", OLD_PREVIEW), "{}")
            self.assertEqual(pg.evaluate("window.__detached"), "mdse-workbench", "old main-window view retired")
            cmds = set(pg.evaluate("Object.keys(window.__cmds)"))
            self.assertTrue({"open", "refresh", "show-note", "table", "canvas", "save-canvas"} <= cmds, cmds)
            self.assertFalse(pg.evaluate("window.__cmds['save-canvas'].checkCallback(true)"), "nothing to save yet")

            # The panel opens in the RIGHT sidebar and now includes governed-note search.
            # It still uses Obsidian's file explorer for filesystem navigation.
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            self.assertEqual(pg.evaluate("window.__leaves.right.length"), 1)
            self.assertGreaterEqual(pg.locator("input[type=search]").count(), 1)
            self.assertEqual(pg.locator("nav.workareas").count(), 1)
            # Legacy in-place lens assertions below deliberately choose the opt-in reuse mode.
            # Default is a new independent editor tab; preserve that new default.

            # it follows the note Obsidian opens
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", PCE_PATH)
            pg.wait_for_selector("header >> text=ExampleDispenser")
            pg.evaluate("window.__ev['file-open']({ path: 'x.canvas', extension: 'canvas' })")
            self.assertIn("ExampleDispenser", pg.inner_text("header"))

            # D-0143: the functions are one grouped drop-down, not a column of buttons
            self.assertEqual(pg.locator("select.fn").count(), 1); self.assertEqual(pg.locator("nav.tbar").count(), 0)
            self.assertEqual(pg.locator("select.fn option").count(), 21, "Technical parameters is available alongside existing exploration functions")
            self.assertTrue(pg.locator("details.model-context").evaluate("el => el.open"), "context stays open after note follow")
            pg.select_option("select.fn", label="Find similar")
            pg.wait_for_selector("select[aria-label='Relationship kind']")
            self.assertEqual(pg.evaluate("document.querySelector(\"select.fn\").selectedOptions[0].textContent"), "Find similar")

            # Tables render inside the one Workbench sidebar, not in an editor tab.
            for lens in ("Tables", "Structure"):
                pg.select_option("select.fn", label=lens)
            pg.wait_for_selector("table")
            self.assertEqual(pg.evaluate("window.__leaves.main.filter(l => l.type === 'mdse-table').length"), 0)
            self.assertEqual(pg.evaluate("window.__leaves.right.length"), 1)
            self.assertEqual(pg.evaluate("document.querySelector('select.fn').selectedOptions[0].textContent"), "Structure")
            pg.evaluate("window.__cmds['table'].callback()")
            pg.evaluate("window.__modal.onChooseItem(['structure', 'Structure'])")
            pg.wait_for_selector("table")
            self.assertEqual(pg.evaluate("window.__leaves.main.length"), 0)

            # canvas: each view is a new scratch file in the main window (D-0140)
            pg.click("button:has-text('Canvas in main window')")
            pg.wait_for_selector("text=/not saved/")
            pg.click("button:has-text('Canvas in main window')")
            pg.wait_for_function("() => window.__plugin.previews.size === 2")
            paths = pg.evaluate("[...window.__plugin.previews.keys()]")
            session = pg.evaluate("window.__plugin.previewSession")
            PREVIEW = f"99_System/22_Views/Workbench Preview {session}-1.canvas"
            self.assertEqual(paths, [PREVIEW, PREVIEW.replace("-1.canvas", "-2.canvas")])
            self.assertEqual(sorted(pg.evaluate("Object.keys(window.__files)")), sorted([OLD_PREVIEW, *paths]))
            doc = json.loads(pg.evaluate("p => window.__files[p]", PREVIEW))
            self.assertTrue(any(n["type"] == "text" and n["text"].startswith("**[[" + PCE_PATH[:-3] + "|") for n in doc["nodes"]))
            self.assertTrue(all(w[0] == "main" for w in pg.evaluate("window.__opened")), "never opened in the sidebar")

            # save: pick a folder, never overwrite, remember the choice
            self.assertTrue(pg.evaluate("window.__cmds['save-canvas'].checkCallback(true)"))
            pg.evaluate("(window.__sv = window.__plugin.saveWithPicker(), 0)")
            choices = pg.evaluate("window.__modal.getItems()")
            self.assertEqual(choices[0], "99_System/23_Saved_Views")
            self.assertNotIn("99_System/22_Views", choices)
            pg.evaluate("window.__modal.close(); window.__modal.onChooseItem('00 Product Definition/MHE')")
            pg.wait_for_function("Object.keys(window.__files).some(p => p.startsWith('00 Product Definition/MHE/') && p.endsWith('.canvas'))")
            pg.wait_for_function("window.__data?.lastFolder === '00 Product Definition/MHE'")
            n_files = pg.evaluate("Object.keys(window.__files).length")
            pg.evaluate("(window.__sv = window.__plugin.saveWithPicker(), 0)")
            pg.evaluate("window.__modal.close(); window.__modal.onChooseItem('00 Product Definition/MHE')")
            pg.wait_for_function("n => Object.keys(window.__files).length > n", arg=n_files)
            self.assertTrue(any(k.endswith("(2).canvas") for k in pg.evaluate("Object.keys(window.__files)")))
            self.assertEqual(pg.evaluate("window.__data.lastFolder"), "00 Product Definition/MHE")
            # Personal settings remain at the existing Obsidian storage location.
            # External edits must never be overwritten by a stale session.
            pg.evaluate("window.__data = {...window.__data, externalMarker:'keep'}")
            outcome = pg.evaluate("async () => { try { await window.__plugin.saveSettings(); return 'saved'; } catch(e) { return e.message; } }")
            self.assertIn("changed since load", outcome)
            self.assertEqual(pg.evaluate("window.__data.externalMarker"), "keep")

            # cancel: nothing written
            pg.evaluate("(window.__sv = window.__plugin.saveWithPicker(), 0)")
            pg.evaluate("window.__modal.close()")
            pg.wait_for_timeout(300)
            self.assertEqual(pg.evaluate("Object.keys(window.__files).length"), n_files + 1)

            # Review actions: validated, undoable, and only on notes in the index
            old = notes[ISSUE]
            msg = pg.evaluate("async p => { const r = await window.__plugin.updateNote(p, { kind: 'status', value: 'Closed' }); window.__u = r.undo; return r.message; }", ISSUE)
            self.assertIn("Closed", msg)
            self.assertIn("status: Closed", pg.evaluate("p => window.__notes[p]", ISSUE))
            self.assertEqual(pg.evaluate("window.__u()"), "Undone.")
            self.assertEqual(pg.evaluate("p => window.__notes[p]", ISSUE), old)
            pg.evaluate("async p => { const r = await window.__plugin.updateNote(p, { kind: 'removeFlag', type: 'flagNote', title: 'Check pin', nth: 0 }); window.__u = r.undo; }", ISSUE)
            self.assertNotIn("flagNote", pg.evaluate("p => window.__notes[p]", ISSUE))
            pg.evaluate("p => { window.__notes[p] += 'edited'; }", ISSUE)
            # The shared transaction engine now rejects stale undo before preparing writes.
            edited = pg.evaluate("p => window.__notes[p]", ISSUE)
            journals = pg.evaluate("Object.keys(window.__files).filter(p => p.startsWith('_ops/Transactions/')).sort()")
            result = pg.evaluate("async () => { try { await window.__u(); return 'unexpected success'; } catch (e) { return e.message; } }")
            self.assertEqual(result, "Stale transaction baseline: " + ISSUE)
            self.assertEqual(pg.evaluate("p => window.__notes[p]", ISSUE), edited,
                             "stale undo preserves the intervening edit")
            self.assertEqual(pg.evaluate("Object.keys(window.__files).filter(p => p.startsWith('_ops/Transactions/')).sort()"), journals,
                             "stale undo must not prepare another transaction")
            err = pg.evaluate("async () => { try { await window.__plugin.updateNote('nope.md', { kind: 'status', value: 'x' }); } catch (e) { return String(e.message); } }")
            self.assertIn("not in the index", err)
            err = pg.evaluate("async p => { try { await window.__plugin.updateNote(p, { kind: 'status', value: 'x' }); } catch (e) { return String(e.message); } }", PCE_PATH)
            self.assertIn("Issue notes only", err)

            pg.evaluate("window.__plugin.onunload()")
            self.assertTrue(pg.evaluate("ps => ps.every(p => p in window.__files)", [OLD_PREVIEW, *paths]), "unload retains previews for explicit cleanup")
            self.assertEqual(pg.evaluate("p => window.__files[p]", OLD_PREVIEW), "{}")
            b.close()
        self.assertEqual(errors, [])

    def test_related_note_checkboxes_reflect_canvas_and_update_inclusion(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = browser.new_page(viewport={"width": 1300, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__plugin.openPanel()")
            pair = pg.evaluate("""async () => {
                await window.__plugin.ensureIndex();
                const ix = window.__plugin.ix;
                const edge = ix.edges.find(e => e.to && !e.reverse && ix.notes.has(e.from)
                    && ix.notes.has(e.to) && e.from !== e.to);
                return edge ? [edge.from, edge.to, ix.notes.get(edge.to).title] : null;
            }""")
            self.assertIsNotNone(pair)
            origin, neighbor, label = pair
            canvas = "99_System/23_Saved_Views/Membership.canvas"
            pg.evaluate("""a => {
                const [origin,neighbor,path] = a;
                window.__files[path] = JSON.stringify({nodes:[
                    {id:'one',type:'file',file:origin,x:0,y:0,width:280,height:160},
                    {id:'two',type:'file',file:neighbor,x:400,y:0,width:280,height:160}
                ],edges:[]});
                const view = {file:{path},getViewType:()=> 'canvas',containerEl:{isConnected:true},
                    save:async()=>{},canvas:{selection:new Set()}};
                const leaf = {view};
                window.__app.workspace.activeLeaf = leaf;
                window.__plugin.canvasLeaf = leaf;
                window.__plugin.apps.forEach(a=>a.setWorkflow('document','note',origin));
            }""", [origin, neighbor, canvas])
            enter_model_tools(pg)
            checkbox = pg.get_by_role("checkbox", name="Include " + label).first
            checkbox.wait_for(state="visible")
            pg.wait_for_function("""n => {
                const box=[...document.querySelectorAll('input[type=checkbox]')].find(x=>x.getAttribute('aria-label')===n);
                return !!box && !box.disabled && box.checked;
            }""", arg="Include " + label)
            checkbox.uncheck()
            # A Canvas selection refresh must not discard the unchecked, not-yet-applied choice.
            pg.evaluate("""() => {
                const t=window.__plugin.canvasLeaf.view;
                const first=JSON.parse(window.__files[t.file.path]).nodes[0];
                t.canvas.selection=new Set([{getData:()=>first}]);
                window.__plugin.canvasSelection();
            }""")
            pg.wait_for_function("""n => {
                const box=[...document.querySelectorAll('input[type=checkbox]')].find(x=>x.getAttribute('aria-label')===n);
                return !!box && !box.disabled && !box.checked;
            }""", arg="Include " + label)
            pg.get_by_role("button", name="Update included elements").first.click()
            pg.wait_for_timeout(350)
            diagnostic = pg.evaluate("""p => ({
              message: document.body.innerText.slice(-1200),
              canvas: window.__plugin.canvasTarget()?.path,
              nodes: JSON.parse(window.__files[p]).nodes.map(n => ({id:n.id,file:n.file,text:n.text?.slice(0,45)})),
              notices: window.__notices.slice(-5)
            })""", canvas)
            self.assertEqual(len(diagnostic["nodes"]), 1, diagnostic)
            self.assertTrue(pg.evaluate("a => JSON.parse(window.__files[a[0]]).nodes.some(n=>n.file===a[1])", [canvas, origin]))
            self.assertEqual(len(notes), pg.evaluate("Object.keys(window.__notes).length"),
                             "model notes are not removed")
            pg.wait_for_function("""n => {
                const box=[...document.querySelectorAll('input[type=checkbox]')].find(x=>x.getAttribute('aria-label')===n);
                return !!box && !box.disabled && !box.checked;
            }""", arg="Include " + label)
            checkbox = pg.get_by_role("checkbox", name="Include " + label).first
            checkbox.check()
            pg.get_by_role("button", name="Update included elements").first.click()
            pg.wait_for_function("p => JSON.parse(window.__files[p]).nodes.length === 2", arg=canvas)
            browser.close()
        self.assertEqual(errors, [])

    def test_add_part_automatically_rebuilds_visible_canvas_relationships(self):
        # Use a modeled relationship from the Golden Charger fixture, not synthetic frontmatter.
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = browser.new_page(viewport={"width": 1200, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__plugin.openPanel()")
            pair = pg.evaluate("""async () => {
                await window.__plugin.ensureIndex();
                const ix = window.__plugin.ix;
                const edge = ix.edges.find(e => e.kind === 'hasPart' && e.to && !e.reverse
                    && ix.notes.has(e.from) && ix.notes.has(e.to) && e.from !== e.to)
                    || ix.edges.find(e => e.to && !e.reverse && ix.notes.has(e.from)
                        && ix.notes.has(e.to) && e.from !== e.to);
                return edge ? [edge.from, edge.to] : null;
            }""")
            self.assertIsNotNone(pair, "Golden Charger must contain a valid relation between two governed notes")
            # Begin with the source card alone and no drawn relationships.
            pg.evaluate("async p => await window.__plugin.addToCanvasPreview(null, [p], false)", pair[0])
            pg.wait_for_function("Object.keys(window.__files).some(p => p.endsWith('.canvas'))")
            path = pg.evaluate("Object.keys(window.__files).find(p => p.endsWith('.canvas'))")
            before = pg.evaluate("p => JSON.parse(window.__files[p])", path)
            self.assertEqual(len(before["nodes"]), 1)
            self.assertEqual(len(before["edges"]), 0)
            old = [(n["id"], n["x"], n["y"]) for n in before["nodes"]]
            pg.evaluate("""p => {
                const view = {file:{path:p},getViewType:()=> 'canvas',containerEl:{isConnected:true},
                    save:async()=>{},canvas:{selection:new Set()}};
                const leaf = {view};
                window.__app.workspace.activeLeaf = leaf;
                window.__plugin.canvasLeaf = leaf;
            }""", path)
            msg = pg.evaluate("async p => await window.__plugin.addToCanvasPreview(p[0], [p[1]])", pair)
            after = pg.evaluate("p => JSON.parse(window.__files[p])", path)
            self.assertIn("relationships refreshed automatically", msg)
            self.assertEqual(len(after["nodes"]), 2)
            self.assertGreaterEqual(len(after["edges"]), 1, "the model's existing relationship appears without manual refresh")
            self.assertEqual([(n["id"], n["x"], n["y"]) for n in after["nodes"][:1]], old,
                             "original card is not moved")
            self.assertEqual(pg.evaluate("window.__leaves.main.filter(l => l.type === 'mdse-workflow-tab').length"), 0)
            self.assertEqual(pg.evaluate("Object.keys(window.__notes).length"), len(notes),
                             "Canvas addition never creates model notes")
            browser.close()
        self.assertEqual(errors, [])

    def test_discovery_turns_off_for_unrelated_selection_and_manual_toggle(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        paths = list(notes)[:3]
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = browser.new_page(viewport={"width": 1200, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("""p => {
                const [origin, neighbor, unrelated] = p;
                const cp = '99_System/22_Views/Workbench Preview '+window.__plugin.previewSession+'-'+(++window.__plugin.previewSeq)+'.canvas';
                window.__files[cp] = JSON.stringify({
                    nodes: [
                        {id:'file1',type:'file',file:origin,x:0,y:0,width:280,height:120},
                        {id:'file2',type:'file',file:neighbor,x:320,y:0,width:280,height:120},
                        {id:'mdse-discovery:temp',type:'file',file:unrelated,x:640,y:0,width:280,height:120}
                    ],
                    edges: [{id:'a0',fromNode:'file1',toNode:'mdse-discovery:temp',fromSide:'right',toSide:'left',toEnd:'arrow'}]
                });
                const view = {file:{path:cp},containerEl:{isConnected:true},getViewType:()=> 'canvas',save:async()=>{},
                    canvas:{selection:new Set()}};
                const leaf = {view};
                window.__app.workspace.activeLeaf = leaf;
                window.__plugin.canvasLeaf = leaf;
                window.__plugin.previews.set(cp,{path:cp,fileName:'Discovery test.canvas',edgeIds:new Set(['a0']),discovery:{workflow:'structure',all:true}});
                window.__plugin.discoveryPath = cp;
                window.__plugin.discoveryBoundaryPaths = new Set([origin,neighbor]);
                window.__testing = {cp,origin,neighbor,unrelated,view};
            }""", paths)
            self.assertTrue(pg.evaluate("window.__plugin.isDiscoveryActive()"))
            pg.evaluate("""() => {
                const t = window.__testing;
                t.view.canvas.selection = new Set([{getData:()=>({id:'file2',type:'file',file:t.neighbor})}]);
                window.__plugin.canvasSelection();
            }""")
            self.assertTrue(pg.evaluate("window.__plugin.isDiscoveryActive()"), "a directly related selection keeps discovery active")
            pg.evaluate("""() => {
                const t = window.__testing;
                t.view.canvas.selection = new Set([{getData:()=>({id:'outside',type:'file',file:t.unrelated})}]);
                window.__plugin.canvasSelection();
            }""")
            pg.wait_for_function("!window.__plugin.isDiscoveryActive()")
            pg.wait_for_function("() => JSON.parse(window.__files[window.__testing.cp]).nodes.length === 2")
            self.assertEqual(pg.evaluate("JSON.parse(window.__files[window.__testing.cp]).edges.length"), 0)
            self.assertEqual(len(notes), pg.evaluate("Object.keys(window.__notes).length"), "model notes remain unchanged")
            pg.evaluate("""() => {
                const t=window.__testing;
                window.__plugin.previews.get(t.cp).discovery={workflow:'structure',all:true};
                window.__plugin.discoveryPath=t.cp;
                window.__plugin.discoveryBoundaryPaths=new Set([t.origin,t.neighbor]);
            }""")
            self.assertTrue(pg.evaluate("window.__plugin.isDiscoveryActive()"))
            msg = pg.evaluate("async () => await window.__plugin.stopDiscoveryOnCanvas()")
            self.assertIn("Discover Related off", msg)
            self.assertFalse(pg.evaluate("window.__plugin.isDiscoveryActive()"))
            browser.close()
        self.assertEqual(errors, [])

    def test_workflow_switch_stays_in_one_sidebar_and_preserves_notes(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        primary = "10_Model/Charger.md"
        other = next(p for p in notes if p != primary)
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = browser.new_page(viewport={"width": 1300, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", primary)
            pg.wait_for_selector("header >> text=Charger")
            before = pg.evaluate("JSON.stringify(window.__notes)")
            self.assertEqual(pg.locator("select[aria-label='Workflow opening behavior']").count(), 0)
            for area in ("Define", "Structure", "Verify", "Document"):
                pg.select_option("select[aria-label='Work type']", area.lower())
                pg.locator("select.fn").wait_for(state="visible")
                self.assertEqual(pg.evaluate("window.__leaves.main.length"), 0)
                self.assertEqual(pg.evaluate("window.__leaves.right.length"), 1)
            self.assertEqual(pg.evaluate("JSON.stringify(window.__notes)"), before)
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", other)
            pg.wait_for_function("p => window.__leaves.right[0].view.app_.selected() === p", arg=other)
            pg.select_option("select[aria-label='Work type']", "structure")
            self.assertEqual(pg.evaluate("window.__leaves.right[0].view.app_.selected()"), other)
            self.assertEqual(pg.evaluate("window.__leaves.main.length"), 0)
            browser.close()
        self.assertEqual(errors, [])

    def test_cross_type_term_discovery_groups_notes_and_opens_fresh_canvas_without_linking(self):
        def record(label, kind, content, suffix):
            return f"---\ntype: {kind}\nuid: 20261120220911{suffix}\nname: {label}\nstatus: Draft\n---\n# {label}\n\n{content}\n"
        notes = {
            "20/REQ.md": record("Battery Cooling", "Requirement", "The battery cooling fan shall stop at 60 C.", "req"),
            "40/VER.md": record("Cooling verification", "Verification", "Test the battery cooling fan and record shutdown.", "ver"),
            "30/OBJ.md": record("Cooling Fan", "Object", "Mechanical battery cooling fan motor.", "obj"),
        }
        errors = []
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = browser.new_page(viewport={"width": 1300, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "20/REQ.md")
            pg.wait_for_selector("header >> text=Battery Cooling")
            pg.select_option("select.fn", label="Find shared terms")
            pg.wait_for_selector(".term-suggestions button:has-text('cooling')")
            pg.click(".term-suggestions button:has-text('cooling')")
            pg.wait_for_function("() => document.querySelectorAll('.term-hit').length === 3")
            self.assertEqual(pg.locator(".term-hit").count(), 3)
            self.assertIn("Requirement", pg.locator(".term-discovery").inner_text())
            self.assertIn("Verification", pg.locator(".term-discovery").inner_text())
            self.assertIn("Object", pg.locator(".term-discovery").inner_text())
            pg.click("button:has-text('Select displayed')")
            pg.wait_for_selector("text=3 selected")
            old = pg.evaluate("JSON.stringify(window.__notes)")
            pg.click("button:has-text('New grouped Canvas')")
            pg.wait_for_function("() => Object.keys(window.__files).some(p => p.endsWith('.canvas'))")
            canvas_file = pg.evaluate("Object.keys(window.__files).find(p => p.endsWith('.canvas'))")
            canvas = json.loads(pg.evaluate("p => window.__files[p]", canvas_file))
            self.assertEqual(len([n for n in canvas['nodes'] if n['type'] == 'text' and n.get('text', '').startswith('**[[')]), 3,
                             "Canvas uses link-backed text cards for actual model notes")
            self.assertEqual(len(canvas['edges']), 0, "matching words must not invent model relationships")
            self.assertEqual(pg.evaluate("JSON.stringify(window.__notes)"), old)
            self.assertEqual(pg.evaluate("window.__leaves.right[0].view.app_.lens()"), "terms")
            browser.close()
        self.assertEqual(errors, [])

    def test_external_file_block_and_the_change_flow_drawing_step(self):
        """D-0173: an mdse-file block is drawn in the note with Remove (and Undo); the Change flow's Pull the drawing
        step adds a drawing through the host and marks the section's Drawing field."""
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        block = "```mdse-file\nkind: drawing\nroot: drawings\nfile: Synthetic/1000001 B02.pdf\nrev: B02\nsha256: " + "ab" * 32 + "\nsize: 10\nmtime: 1\nadded: 2026-11-29T16:00:00\nby: pat\n```"
        part = "---\ntype: Part\nuid: 20260101000000000-ext\npartNumber: \"1000001\"\nrevision: B02\n---\n# 1000001 B02\n\nNotes.\n\n## Drawing\n\n" + block + "\nDrawing `drawings:Synthetic/1000001 B02.pdf`, revision B02 on the file name, added 2026-11-29 by pat. The file stays in its folder; it is shown here, not copied.\n\n## Source: EA\n\n- x\n"
        notes["BOM/Parts/1000001 B02.md"] = part
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            self.assertIn("add-drawing", pg.evaluate("Object.keys(window.__cmds)"))
            self.assertIn("add-datasheet", pg.evaluate("Object.keys(window.__cmds)"))
            self.assertEqual(pg.evaluate("window.__plugin.settings.extRoots.map(r => r.name + ':' + r.kind)"), ["drawings:drawing", "datasheets:datasheet", "redlines:drawing"], "drawings, datasheets and exported redlines are separate folders (D-0210)")
            # Obsidian's element helpers, as the real app adds them
            pg.evaluate("""() => { const P = HTMLElement.prototype;
              P.createEl = function (t, o = {}) { const e = document.createElement(t); if (o.text) e.textContent = o.text; if (o.cls) e.className = o.cls; this.append(e); return e; };
              P.createDiv = function (o = {}) { return this.createEl('div', o); }; P.createSpan = function (o = {}) { return this.createEl('span', o); };
              P.addClass = function (c) { this.classList.add(c); }; P.setText = function (t) { this.textContent = t; }; }""")
            src = block.split("\n", 1)[1].rsplit("\n", 1)[0]
            pg.evaluate("async (s) => { const el = document.createElement('div'); el.id = 'blk'; document.body.append(el); await window.__plugin.renderExtBlock(s, el, { sourcePath: 'BOM/Parts/1000001 B02.md' }); }", src)
            shown = pg.inner_text("#blk")
            self.assertIn("Drawing: drawings: Synthetic/1000001 B02.pdf · revision B02", shown)
            self.assertIn("Drawing retained as a link; exact revision control not confirmed.", shown)
            self.assertEqual(pg.locator("#blk a", has_text="Open supporting document").count(), 1)
            pg.locator("#blk button", has_text="Remove from note").click()
            pg.wait_for_function("() => !window.__notes['BOM/Parts/1000001 B02.md'].includes('mdse-file')")
            after = pg.evaluate("window.__notes['BOM/Parts/1000001 B02.md']")
            self.assertNotIn("## Drawing", after); self.assertIn("## Source: EA", after)
            pg.locator(".fake-notice button", has_text="Undo").click()
            pg.wait_for_function("p => window.__notes[p].includes('mdse-file')", arg="BOM/Parts/1000001 B02.md")
            self.assertEqual(pg.evaluate("window.__notes['BOM/Parts/1000001 B02.md']"), part, "Undo gives the note back byte for byte")
            # the Change flow: Pull the drawing calls the host's search and marks the Drawing field
            pg.evaluate("""() => { window.__plugin.attachExternal = async (p, kind, o) => { window.__attach = [p, kind, o.rev, o.flowId]; return { kind, root: 'drawings', file: 'x.pdf', rev: 'B02' }; }; }""")
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/Charger.md")
            pg.wait_for_selector("header >> text=Charger")
            start_flow(pg, "CHG")
            pg.wait_for_selector(".mdfl >> text=Change flow")
            pg.locator(".mdfl details > summary", has_text="Existing planning sections (optional detail; original gates retained)").click()
            sec = pg.locator(".mdfl details.fs", has_text="Pull the drawing")
            self.assertEqual(sec.count(), 1)
            sec.locator("summary").click()
            self.assertIn("No drawing on Charger yet", sec.inner_text())
            sec.locator("button", has_text="Find and add the drawing").click()
            pg.wait_for_function("() => window.__attach")
            self.assertEqual(pg.evaluate("window.__attach[0]"), "10_Model/Charger.md")
            self.assertEqual(pg.evaluate("window.__attach[1]"), "drawing")
            self.assertRegex(pg.evaluate("window.__attach[3]"), r"^CHG-\d{4}-0001$")
            pg.wait_for_function("() => [...document.querySelectorAll('.mdfl details.fs')].some(d => d.textContent.includes('Pull the drawing') && d.querySelector(\"select[aria-label='Drawing']\") && d.querySelector(\"select[aria-label='Drawing']\").value === 'Added to the note')")
            b.close()
        self.assertEqual(errors, [])

    def test_flow_menu_starts_a_change_flow_and_a_submitted_section_saves_its_record(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/Charger.md")
            pg.wait_for_selector("header >> text=Charger")
            menu = pg.locator("select[aria-label='Choose a flow']")
            self.assertEqual(menu.count(), 1, "the Flow drop-down sits beside the work-area buttons")
            labels = pg.evaluate("() => [...document.querySelectorAll(\"select[aria-label='Choose a flow'] option\")].map(o => o.textContent)")
            for name in ("Change", "New part", "Redline", "Issue", "Review and approve", "Options and alternates", "Specify", "Firmware", "Test plan", "Test report", "Document"):
                self.assertIn(name, labels)
            start_flow(pg, "CHG")
            pg.wait_for_selector(".mdfl >> text=Change flow")
            pg.locator(".mdfl details > summary", has_text="Existing planning sections (optional detail; original gates retained)").click()
            self.assertEqual(pg.evaluate("window.__leaves.main.length"), 0, "a flow opens inside the Workbench, not in a tab")
            self.assertIn("Works on: Charger", pg.locator(".mdfl .fhd").inner_text())
            sec = pg.locator(".mdfl details.fs").first
            # A host index refresh can arrive before the native details toggle event.
            # Toggle closed/open and immediately refresh in the same browser task.
            pg.evaluate("""() => {
                const view = window.__leaves.right[0].view.app_;
                document.querySelector('.change-planning > summary').click();
                view.refresh();
                document.querySelector('.change-planning > summary').click();
                view.refresh();
            }""")
            self.assertTrue(pg.locator(".change-planning").evaluate("el => el.open"))
            sec.locator("select[aria-label='Reason type']").select_option("Issue or defect")
            sec.locator("textarea[aria-label='Reason statement']").fill("Synthetic test reason")
            before = set(pg.evaluate("Object.keys(window.__notes)"))
            pg.locator(".mdfl details.fs").first.locator(".subrow input[type=checkbox]").check()
            pg.wait_for_function("() => Object.keys(window.__notes).some(k => /^_ops\\/Flows\\/CHG-\\d{4}-0001\\.md$/.test(k))")
            added = set(pg.evaluate("Object.keys(window.__notes)")) - before
            self.assertEqual(len(added), 1, added)
            rec = pg.evaluate("p => window.__notes[p]", next(iter(added)))
            self.assertIn("mdseFlow: CHG", rec)
            self.assertIn("## Driving reason", rec)
            self.assertIn("Synthetic test reason", rec)
            self.assertNotIn("\nuid:", rec.split("\n---")[0])
            pg.wait_for_selector(".mdfl details.fs >> nth=0 >> .chip.ok")
            for k, v in notes.items():
                self.assertEqual(pg.evaluate("p => window.__notes[p]", k), v, "a flow never edits a model note")
            labels = pg.evaluate("() => [...document.querySelectorAll(\"select[aria-label='Choose a flow'] option\")].map(o => o.textContent)")
            self.assertIn("Change", labels)
            self.assertTrue(pg.get_by_role("button", name="My work", exact=True).is_visible())
            # D-0171: the ? button writes the flow's guide note and opens it at the first section not yet submitted
            pg.evaluate("window.__app.workspace.openLinkText = async (p) => { window.__linked = p; }")
            pg.locator(".mdfl .fhd button.fhelp").click()
            pg.wait_for_function("() => window.__linked")
            self.assertEqual(pg.evaluate("window.__linked"), "99_System/07_Guides/Flows/Change flow guide.md#2. Raise the request")
            guide = pg.evaluate("p => window.__notes[p]", "99_System/07_Guides/Flows/Change flow guide.md")
            self.assertIn("# Change flow — how to complete it", guide)
            self.assertIn("## 2. Raise the request", guide)
            # D-0170: the flow database is written to .mdse/workbench.db and indexes the record
            pg.wait_for_function("() => window.__bin && window.__bin['.mdse/workbench.db'] && window.__plugin.flowDb && window.__plugin.flowDb.all('SELECT flow_id FROM flows').length === 1", timeout=15000)
            self.assertEqual(pg.evaluate("window.__plugin.flowDb.all('SELECT flow, status, sections_submitted FROM flows')"), [{"flow": "CHG", "status": "open", "sections_submitted": 1}])
            # an unsubmitted edit is kept as a draft on this computer
            pg.locator(".mdfl details.fs").nth(1).locator("summary").click()
            pg.locator(".mdfl textarea[aria-label='Problem statement']").fill("Draft text kept between submits")
            pg.wait_for_function("() => window.__plugin.flowDb.all('SELECT json FROM drafts').some(r => r.json.includes('Draft text kept'))", timeout=5000)
            b.close()
        self.assertEqual(errors, [])

    def test_a_plain_note_change_keeps_the_index_and_a_model_note_change_rebuilds_it(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        notes["Notes/Meeting.md"] = "# Meeting\n\nPlain notes.\n"
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__plugin.openPanel()")
            pg.wait_for_function("() => window.__plugin.ix")
            pg.evaluate("window.__ix0 = window.__plugin.ix; window.__skip0 = window.__plugin.ix.skipped")
            fire = "([ev, p, t]) => { if (t !== null) window.__notes[p] = t; else delete window.__notes[p]; for (const fn of window.__evs['vault:' + ev] || []) fn({ path: p, extension: 'md' }); }"
            pg.evaluate(fire, ["modify", "Notes/Meeting.md", "# Meeting\n\nMore plain notes.\n"])
            pg.evaluate(fire, ["create", "Notes/Daily.md", "# Daily\n"])
            pg.wait_for_timeout(1900)
            self.assertTrue(pg.evaluate("window.__plugin.ix === window.__ix0"), "plain notes do not rebuild the model index")
            self.assertEqual(pg.evaluate("window.__plugin.ix.skipped - window.__skip0"), 1, "the new plain note is counted")
            pg.evaluate(fire, ["delete", "Notes/Daily.md", None])
            self.assertEqual(pg.evaluate("window.__plugin.ix.skipped - window.__skip0"), 0)
            charger = notes["10_Model/Charger.md"]
            pg.evaluate(fire, ["modify", "10_Model/Charger.md", charger.replace("# Charger", "# Charger\n\nEdited.", 1)])
            pg.wait_for_function("() => window.__plugin.ix !== window.__ix0", timeout=6000)
            self.assertEqual(pg.evaluate("window.__plugin.ix.skipped - window.__skip0"), 0, "the full rebuild counts the same")
            b.close()
        self.assertEqual(errors, [])

    def test_edit_lens_adds_relationship_and_element_with_preview_and_undo(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/Charger.md")
            pg.wait_for_selector("header >> text=Charger")
            # This legacy edit regression deliberately opts into in-place tool switching.
            # New-tab preservation is tested separately; it remains the default for engineers.
            pg.select_option("select.fn", label="Edit")
            pg.select_option("select.em", label="Add relationship")

            # relationship: dropdown of kinds, searchable target browser, preview diff, apply, undo
            pg.select_option("select[aria-label=Relationship]", "allocate")
            pg.fill("input[aria-label='Search targets']", "controller")
            pg.click(".pick .it:has-text('Controller')")
            pg.click("button:has-text('Preview')")
            pg.wait_for_selector(".diff .add:has-text('allocate')")
            before = pg.evaluate("p => window.__notes[p]", "10_Model/Charger.md")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => /allocate .* to .*Controller/.test(window.__notes[p])", arg="10_Model/Charger.md")
            pg.wait_for_selector("button:has-text('Undo')")
            pg.click("button:has-text('Undo')")
            pg.wait_for_function("([p, t]) => window.__notes[p] === t", arg=["10_Model/Charger.md", before])
            pg.select_option("select[aria-label=Relationship]", "allocate")      # add it again and keep it for the change/remove steps below
            pg.fill("input[aria-label='Search targets']", "controller")
            pg.click(".pick .it:has-text('Controller')")
            pg.click("button:has-text('Preview')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => /allocate .* to .*Controller/.test(window.__notes[p])", arg="10_Model/Charger.md")

            # "?" help: a short popover, one at a time, closed by the same button
            pg.select_option("select.em", label="Add relationship")
            pg.locator(".mded .q").first.click()
            pg.wait_for_selector(".mded .hlp b")
            self.assertEqual(pg.locator(".mded .hlp").count(), 1)
            pg.locator(".mded .q").first.click()
            self.assertEqual(pg.locator(".mded .hlp").count(), 0)

            # element: folder datalist, new note appears in the vault and opens
            pg.select_option("select.em", label="Add element")
            pg.select_option("select[aria-label=Class]", "Requirement")
            pg.select_option("select[aria-label=Subtype]", "functional")
            pg.fill("input[placeholder=Name]", "Fan shall run")
            pg.fill("textarea", "The fan shall run above 40 C.")
            pg.fill("input[list=mded-folders]", "10_Model/New")
            pg.click("button:has-text('Preview')")
            pg.wait_for_selector(".diff .add:has-text('requirement def')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("() => 'author: skellyspencer' && Object.keys(window.__notes).some(k => /^10_Model\\/New\\/REQ-\\d{5}\\.md$/.test(k))")
            made = pg.evaluate("() => Object.entries(window.__notes).find(([k]) => k.startsWith('10_Model/New/'))[1]")
            self.assertIn("doc /* The fan shall run above 40 C. */", made)
            self.assertIn("name: Fan shall run", made)
            self.assertRegex(made, r"uid: \d{17}skellyspencer")
            pg.wait_for_selector(".msg:has-text('Add Requirement') button:has-text('Undo')")
            pg.click(".msg button:has-text('Undo')")
            pg.wait_for_function("() => Object.entries(window.__notes).some(([k,v]) => k.startsWith('10_Model/New/') && v.includes('status: Retired'))")
            retired = pg.evaluate("() => Object.entries(window.__notes).find(([k]) => k.startsWith('10_Model/New/'))[1]")
            self.assertNotIn("The fan shall run above 40 C.", retired)
            for line in made.splitlines():
                if line.startswith(("id:", "uid:")):
                    self.assertIn(line, retired)
            self.assertIn("remain reserved", retired)

            # change / properties / remove from the note's relationship list
            pg.select_option("select.fn", label="Edit")
            pg.select_option("select.em", label="Relationships")
            pg.wait_for_timeout(500)
            pg.wait_for_selector("table.rl")
            row = pg.locator("table.rl tr", has_text="allocatedTo").first
            row.locator("button:has-text('Edit')").click()
            pg.wait_for_selector("select[aria-label='Add property']")
            pg.select_option("select[aria-label='Add property']", "doc")
            pg.fill("textarea[aria-label=Description]", "Why this part exists")
            pg.select_option("select[aria-label='Add property']", "@custom")
            pg.locator(".prop input[placeholder=name]").fill("supplier")
            pg.locator(".prop input[placeholder=value]").fill("Acme")
            pg.click("button:has-text('Preview changes')")
            pg.wait_for_selector(".diff .add:has-text('attribute supplier')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => /attribute supplier = \"Acme\"/.test(window.__notes[p]) && /doc \\/\\* Why this part exists/.test(window.__notes[p])", arg="10_Model/Charger.md")
            pg.click("button:has-text('Undo')")
            pg.wait_for_function("p => !/attribute supplier/.test(window.__notes[p])", arg="10_Model/Charger.md")
            # remove
            pg.select_option("select.em", label="Relationships")
            pg.locator("table.rl tr", has_text="allocatedTo").first.locator("button:has-text('Remove')").click()
            pg.wait_for_selector(".diff .del")
            cur = pg.evaluate("p => window.__notes[p]", "10_Model/Charger.md")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("([p, t]) => window.__notes[p] !== t && !/allocate .* to .*Controller/.test(window.__notes[p])", arg=["10_Model/Charger.md", cur])
            pg.click("button:has-text('Undo')")

            # a canvas line selected in Obsidian opens in the Edit lens
            ref = pg.evaluate("""() => { const ix = window.__plugin.ix; const e = ix.edges.find((x) => x.ref && x.ref.kind === 'member' && x.kind === 'allocatedTo' && x.to); return e.ref; }""")
            pg.evaluate("""r => { window.__app.workspace.activeLeaf = { view: { getViewType: () => 'canvas', canvas: { selection: new Set([{ id: 'e3~r~' + encodeURIComponent(JSON.stringify(r)) }]) } } }; }""", ref)
            self.assertTrue(pg.evaluate("window.__cmds['edit-canvas-line'].checkCallback(true)"))
            pg.evaluate("window.__cmds['edit-canvas-line'].checkCallback(false)")
            pg.wait_for_selector("select[aria-label='Add property']")
            b.close()
        self.assertEqual(errors, [])

    def test_a_line_drawn_on_the_canvas_becomes_a_relationship_through_the_dropdown(self):
        notes = {f"10_Model/{p.name}": p.read_text() for p in FIX.glob("*.md") if p.name != "README.md"}
        errors = []
        A, B = "10_Model/Controller.md", "10_Model/Power Module.md"
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 900})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("p => { window.__active = p; }", "10_Model/Charger.md")
            pg.evaluate("window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/Charger.md")
            pg.wait_for_selector("header >> text=Charger")
            pg.evaluate("(window.__oc = window.__plugin.openCanvas('structure', {}), 0)")
            pg.wait_for_function("window.__plugin.preview?.path in window.__files")
            PREVIEW = pg.evaluate("window.__plugin.preview.path")

            def draw(edge_id, a, b_):
                """What Obsidian writes when the person drags a line between two cards (its own random id)."""
                pg.evaluate("""([p, id, a, b]) => {
                    const doc = JSON.parse(window.__files[p]);
                    const card = (path) => { let n = doc.nodes.find((x) => x.file === path || (x.text || '').startsWith('**[[' + path.replace(/\\.md$/, '') + '|')); if (!n) { n = { id: 'c' + doc.nodes.length, type: 'file', x: 0, y: 800, width: 280, height: 90, file: path }; doc.nodes.push(n); } return n.id; };
                    doc.edges.push({ id, fromNode: card(a), toNode: card(b), fromSide: 'right', toSide: 'left', toEnd: 'arrow' });
                    window.__files[p] = JSON.stringify(doc);
                    for (const f of window.__evs['vault:modify']) f({ path: p, extension: 'canvas' });
                }""", [PREVIEW, edge_id, a, b_])

            # draw, pick a kind from the dropdown, see the diff, apply: the note gets the relationship and the line is labelled
            before = pg.evaluate("p => window.__notes[p]", A)
            draw("9f3a1c7e5b2d4a60", A, B)
            pg.wait_for_selector(".fake-modal select[aria-label=Relationship]")
            kinds = pg.evaluate("[...document.querySelectorAll('.fake-modal select[aria-label=Relationship] option')].map(o => o.value)")
            self.assertIn("dependsOn", kinds)
            pg.select_option(".fake-modal select[aria-label=Relationship]", "dependsOn")
            pg.wait_for_function("document.querySelector('.fake-modal pre').textContent.includes('+ ') && document.querySelector('.fake-modal pre').textContent.includes('dependency from')")
            self.assertEqual(pg.evaluate("p => window.__notes[p]", A), before, "nothing is written until Apply")
            pg.click(".fake-modal button:has-text('Apply')")
            pg.wait_for_function("p => /dependency from .* to .*PowerModule.*dependsOn/.test(window.__notes[p])", arg=A)
            pg.wait_for_selector(".fake-notice button:has-text('Undo')")
            doc = json.loads(pg.evaluate("p => window.__files[p]", PREVIEW))
            self.assertEqual([e.get("label") for e in doc["edges"] if e["id"] == "9f3a1c7e5b2d4a60"], ["depends on"])

            # undo restores the note and takes the line off the canvas
            pg.click(".fake-notice button:has-text('Undo')")
            pg.wait_for_function("([p, t]) => window.__notes[p] === t", arg=[A, before])
            pg.wait_for_function("p => !JSON.parse(window.__files[p]).edges.some((e) => e.id === '9f3a1c7e5b2d4a60')", arg=PREVIEW)

            # cancel: nothing written, line removed
            draw("11aa22bb33cc44dd", A, B)
            pg.wait_for_selector(".fake-modal button:has-text('Cancel')")
            pg.click(".fake-modal button:has-text('Cancel')")
            pg.wait_for_function("p => !JSON.parse(window.__files[p]).edges.some((e) => e.id === '11aa22bb33cc44dd')", arg=PREVIEW)
            self.assertEqual(pg.evaluate("p => window.__notes[p]", A), before)

            # a line that is not between two notes is refused with a reason and removed
            pg.evaluate("""p => { const doc = JSON.parse(window.__files[p]); doc.nodes.push({ id: 'free1', type: 'text', x: 0, y: 1200, width: 200, height: 80, text: 'just a thought' }); doc.edges.push({ id: '77ee88ff99aa00bb', fromNode: doc.nodes[0].id, toNode: 'free1', fromSide: 'right', toSide: 'left', toEnd: 'arrow' }); window.__files[p] = JSON.stringify(doc); for (const f of window.__evs['vault:modify']) f({ path: p, extension: 'canvas' }); }""", PREVIEW)
            pg.wait_for_function("window.__notices.some((n) => /joins two notes/.test(n))")
            pg.wait_for_function("p => !JSON.parse(window.__files[p]).edges.some((e) => e.id === '77ee88ff99aa00bb')", arg=PREVIEW)

            # pick notes by a word in the name or description, tick some, place them on a canvas (D-0078)
            pg.select_option("select.fn", label="Pick notes")
            pg.fill("input[aria-label='Search for notes to place on a canvas']", "o")
            pg.keyboard.press("Tab")
            pg.wait_for_selector("text=/\\d+ match/")
            pg.click("button:has-text('Tick all listed')")
            self.assertRegex(pg.inner_text("body"), r"[1-9]\d* ticked")
            pg.click("button:has-text('New canvas')")
            pg.wait_for_selector("text=/Canvas preview opened/")
            pg.wait_for_function("p => window.__plugin.preview?.path !== p && window.__plugin.preview?.path in window.__files", arg=PREVIEW)
            PREVIEW = pg.evaluate("window.__plugin.preview.path")
            picked = json.loads(pg.evaluate("p => window.__files[p]", PREVIEW))
            self.assertTrue(any(n["type"] == "text" and n["text"].startswith("**[[" + A[:-3] + "|") for n in picked["nodes"]), "the ticked note is on the canvas")
            self.assertTrue(any(n["type"] == "group" and n.get("label") for n in picked["nodes"]), "boxed by type")
            self.assertTrue(all(n["type"] == "text" for n in picked["nodes"] if n["type"] != "group") and len(picked["nodes"]) >= 3)

            # a card chosen on the canvas becomes the selected note, and its related notes can be added to the canvas (D-0082)
            T, title = pg.evaluate("""() => { const ix = window.__plugin.ix, e = ix.edges.find((x) => x.to && !x.reverse && x.from !== x.to); return [e.to, ix.notes.get(e.to).title]; }""")
            pg.evaluate("p => window.__plugin.openPickCanvas([p], '', false, false, true)", T)
            pg.wait_for_function("p => window.__plugin.preview?.path !== p && window.__plugin.preview?.path in window.__files", arg=PREVIEW)
            PREVIEW = pg.evaluate("window.__plugin.preview.path")
            pg.wait_for_function("p => JSON.parse(window.__files[p]).nodes.length === 1", arg=PREVIEW)
            pg.evaluate("""p => { window.__app.workspace.activeLeaf = { view: { getViewType: () => 'canvas', canvas: { selection: new Set([{ getData: () => ({ type: 'text', text: '**[[' + p.slice(0, -3) + '|x]]**' }) }]) } } }; document.dispatchEvent(new Event('pointerup')); }""", T)
            pg.wait_for_selector(f"header >> text={title}")
            pg.select_option("select.fn", label="Note")
            pg.wait_for_selector("summary:has-text('Related elements — Canvas inclusion')")
            pg.evaluate("""async p => {
                const related=window.__plugin.ix.edges.filter(e=>e.to && !e.reverse && (e.from===p || e.to===p))
                    .map(e=>e.from===p ? e.to : e.from).filter(x=>window.__plugin.ix.notes.has(x));
                return await window.__plugin.addToCanvasPreview(p, related);
            }""", T)
            added = json.loads(pg.evaluate("p => window.__files[p]", PREVIEW))
            self.assertGreaterEqual(len([n for n in added["nodes"] if n["type"] == "text"]), 2, "related notes were added beside the card")
            self.assertTrue(added["edges"], "and joined to it by a line")

            # two or more cards chosen on the canvas open the Common related lens, found by the 300 ms look, without any click (D-0084)
            two = pg.evaluate("""() => { const e = window.__plugin.ix.edges.find((x) => x.to && !x.reverse && x.from !== x.to); return [e.from, e.to]; }""")
            pg.evaluate("""ps => { const card = (p) => ({ getData: () => ({ type: 'text', text: '**[[' + p.slice(0, -3) + '|x]]**' }) }); window.__app.workspace.activeLeaf = { view: { getViewType: () => 'canvas', canvas: { selection: new Set(ps.map(card)) } } }; }""", two)
            pg.wait_for_selector("text=Chosen on the canvas", timeout=3000)
            self.assertEqual(pg.evaluate("document.querySelector(\"select.fn\").selectedOptions[0].textContent"), "Common related")
            pg.wait_for_selector("text=/Related to all 2/")
            # one card again: back to the note
            pg.evaluate("""p => { window.__app.workspace.activeLeaf = { view: { getViewType: () => 'canvas', canvas: { selection: new Set([{ getData: () => ({ type: 'text', text: '**[[' + p.slice(0, -3) + '|x]]**' }) }]) } } }; }""", two[0])
            pg.wait_for_function("document.querySelector(\"select.fn\").selectedOptions[0].textContent === 'Note'", timeout=3000)

            # Structure view: full tree or direct parts, and tick rows to add to the canvas (D-0085)
            pg.select_option("select.fn", label="Structure")
            pg.wait_for_selector("select[aria-label='How much of the structure']")
            pg.select_option("select[aria-label='How much of the structure']", label="Direct parts only")
            pg.wait_for_selector("button:has-text('Update included elements')")
            pg.locator("input[aria-label^='Include ']").first.check()
            pg.get_by_role("button", name="Update included elements").first.click()
            pg.wait_for_selector("text=/Updated included elements|Canvas preview opened/")
            pg.get_by_role("button", name="Check all", exact=False).first.click()
            pg.get_by_role("button", name="Update included elements").first.click()
            pg.wait_for_selector("text=/Updated included elements|Canvas preview opened/")
            # children go in a row below the parent (D-0090)
            if pg.locator("button:has-text('children to canvas')").count():
                pg.click("button:has-text('children to canvas')")
                pg.wait_for_selector("text=/Added \\d+ note|already on the canvas/")
            # a canvas of this view (D-0088): complete BOM and direct parts
            for label in ("Canvas: complete BOM", "Canvas: direct parts"):
                previous = pg.evaluate("window.__plugin.preview?.path")
                pg.click(f"button:has-text('{label}')")
                pg.wait_for_function("p => window.__plugin.preview?.path !== p && window.__plugin.preview?.path in window.__files", arg=previous, timeout=4000)
                doc = pg.evaluate("JSON.parse(window.__files[window.__plugin.preview.path])")
                self.assertTrue(all(e["fromSide"] == "bottom" and e["toSide"] == "top" for e in doc["edges"]), label)
                pg.wait_for_selector("button:has-text('Canvas: direct parts')")
            # the canvas open in the main window is the one added to, and nothing on it moves (D-0089)
            pg.evaluate("""() => { window.__files['Mine.canvas'] = JSON.stringify({ nodes: [{ id: 'memo', type: 'text', x: 5, y: 7, width: 100, height: 50, text: 'mine' }], edges: [] });
              window.__files['99_System/22_Views/Workbench Preview 1.canvas'] = ''; window.__app.workspace.activeLeaf = { view: { getViewType: () => 'canvas', file: { path: 'Mine.canvas' }, canvas: { selection: new Set() }, save: async () => {} } }; }""")
            pg.evaluate("""async p => await window.__plugin.addToCanvasPreview(p, [p])""", T)
            pg.wait_for_function("() => JSON.parse(window.__files['Mine.canvas']).nodes.length > 1", timeout=4000)
            mine = pg.evaluate("JSON.parse(window.__files['Mine.canvas'])")
            self.assertEqual([n for n in mine["nodes"] if n["id"] == "memo"][0]["x"], 5)
            self.assertEqual(pg.evaluate("window.__files['99_System/22_Views/Workbench Preview 1.canvas']"), "", "the preview was not touched")
            # auto-layout is a separate action
            pg.evaluate("""() => { const d = JSON.parse(window.__files['Mine.canvas']); const keep = d.nodes.filter((n) => n.id !== 'memo'), other = [...window.__plugin.ix.notes.keys()].find((k) => !keep.some((n) => n.text.includes(k.slice(0, -3))));
              d.nodes.push({ id: 'pile', type: 'text', x: keep[0].x, y: keep[0].y, width: 280, height: 90, text: '**[[' + other.slice(0, -3) + '|x]]**' }); window.__files['Mine.canvas'] = JSON.stringify(d); }""")
            scrambled = pg.evaluate("window.__files['Mine.canvas']")
            pg.click("button:has-text('Auto-layout canvas')")
            pg.wait_for_function("s => window.__files['Mine.canvas'] !== s", arg=scrambled, timeout=4000)
            laid = pg.evaluate("JSON.parse(window.__files['Mine.canvas'])")
            self.assertEqual([n for n in laid["nodes"] if n["id"] == "memo"][0]["y"], 7)
            pg.click("button:has-text('Refresh canvas')")
            pg.wait_for_selector("text=/already matches the vault|Refreshed Mine.canvas/")
            self.assertEqual(errors, [])

    def test_ports_tab_adds_port_connection_and_flow_with_checks(self):
        notes = {f"10_Model/{q.name}": q.read_text() for q in (ROOT / "testing/fixtures/charger-ports").glob("*.md")}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 1000})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/Charger.md")
            pg.wait_for_selector("header >> text=Charger")
            pg.select_option("select.fn", label="Edit")
            pg.select_option("select.em", label="Ports")

            # a conjugated, counted port typed by a port definition chosen in the browser
            pg.select_option("select[aria-label=Add]", "port")
            pg.fill(".mded input[placeholder='e.g. dcOut']", "aux")
            pg.click(".mded details:has-text('Choose') summary")
            pg.fill("input[aria-label='Search targets']", "DcPort")
            pg.click(".pick .it:has-text('DcPort')")
            pg.check(".mded .hq:has-text('Conjugated') input[type=checkbox]")
            pg.fill(".mded input[placeholder^='e.g. 2 or']", "0..1")
            pg.click("button:has-text('Preview')")
            pg.wait_for_selector(".diff .add:has-text('port aux : ~')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => /port aux : ~OBJ_00002::DcPort\\[0\\.\\.1\\];/.test(window.__notes[p])", arg="10_Model/Charger.md")

            # the "?" for conjugation opens the short definition
            pg.locator(".mded .hq:has-text('Conjugated') .q").click()
            pg.wait_for_selector(".mded .hlp b:has-text('Conjugated')")

            # Editing pins the source. To inspect a different note in this same Workbench,
            # the engineer must leave Edit and explicitly choose Follow first.
            pg.select_option("select.fn", label="Note")
            pg.locator("header button:has-text('Follow')").click()
            # a flow that runs against the direction is refused with the reason
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/Station.md")
            pg.wait_for_selector("header >> text=Station")
            pg.select_option("select.fn", label="Edit")
            pg.select_option("select.em", label="Ports")
            pg.select_option("select[aria-label=Add]", "flow")
            pg.fill(".mded input[placeholder='e.g. charger.dcOut']:nth-of-type(1)", "battery.dcIn.flowOut")
            pg.locator(".mded input[list=mded-paths]").nth(1).fill("charger.dcOut.flowOut")
            pg.click("button:has-text('Preview')")
            pg.wait_for_selector(".callout:has-text('a flow starts at an out')")
            pg.locator(".mded input[list=mded-paths]").nth(0).fill("charger.dcOut.flowOut")
            pg.locator(".mded input[list=mded-paths]").nth(1).fill("battery.dcIn.flowOut")
            pg.click("button:has-text('Preview')")
            pg.wait_for_selector(".diff .add:has-text('flow from charger.dcOut.flowOut to battery.dcIn.flowOut')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => /flow from charger.dcOut.flowOut to battery.dcIn.flowOut;/.test(window.__notes[p])", arg="10_Model/Station.md")
            # and it can be removed again from the list
            pg.locator(".mded table.rl tr:has-text('flow from') button:has-text('Remove')").click()
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => !/flow from/.test(window.__notes[p])", arg="10_Model/Station.md")
            b.close()
        self.assertEqual(errors, [])

    def test_merge_has_its_own_entry_points_and_takes_two_chosen_notes(self):
        notes = {f"10_Model/{q.name}": q.read_text() for q in (ROOT / "testing/fixtures/charger-merge").glob("*.md")}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 1000})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/CHG-1.md")
            pg.wait_for_selector("header >> text=CHG-1")
            # compare (D-0092)
            pg.select_option("select.fn", label="Compare notes")
            pg.wait_for_selector("text=Choose the second note above.")
            pg.select_option("select[aria-label='Note to compare with']", value="10_Model/Charger.md")
            pg.wait_for_selector("text=Properties that differ")
            pg.wait_for_selector("text=Structure, down to the parts that differ")
            pg.wait_for_selector("text=/\\d+ differences?:/")
            # from the note itself
            pg.select_option("select.fn", label="Note")
            pg.click("button:has-text('Merge with another note')")
            pg.wait_for_selector("text=/as the same part as/")
            # from the Note menu
            pg.select_option("select.fn", label="Dashboard")
            pg.select_option("select.fn", label="Merge notes")
            pg.wait_for_selector("text=/as the same part as/")
            # A pinned Edit/Compare context ignores Canvas selection. Follow is required
            # before the original Workbench can enter Common related from chosen cards.
            pg.select_option("select.fn", label="Common related")
            pg.locator("header button:has-text('Follow')").click()
            pg.evaluate("""ps => { const card = (p) => ({ getData: () => ({ type: 'text', text: '**[[' + p.slice(0, -3) + '|x]]**' }) }); window.__app.workspace.activeLeaf = { view: { getViewType: () => 'canvas', canvas: { selection: new Set(ps.map(card)) } } }; }""", ["10_Model/Charger.md", "10_Model/CHG-1.md"])
            pg.click("button:has-text('Merge these two')")
            pg.wait_for_selector("text=/as the same part as/")
            self.assertEqual(pg.locator("select[aria-label='Which note stays']").input_value(), "other", "CHG-1 is the BOM part, so it stays")
            pg.click("button:has-text('Preview alias')")
            pg.wait_for_selector(".diff .add:has-text('aliasOf')")
            # one step: merge now keeps the BOM note and retires the other (D-0091)
            pg.click("button:has-text('Merge now')")
            pg.wait_for_selector("text=Who owns what")
            pg.click("button:has-text('Preview merge')")
            pg.wait_for_selector(".callout:has-text('retired after merging')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("() => /status: Retired/.test(window.__notes['10_Model/Charger.md'])", timeout=4000)
            stub = pg.evaluate("window.__notes['10_Model/Charger.md']")
            self.assertIn("mergedInto", stub); self.assertNotIn("```sysml", stub)
            self.assertNotIn("status: Retired", pg.evaluate("window.__notes['10_Model/CHG-1.md']"))
            self.assertNotIn("aliasOf", pg.evaluate("window.__notes['10_Model/CHG-1.md']"))
            self.assertEqual(errors, [])
            b.close()

    def test_merge_tab_finds_matches_marks_aliases_merges_and_undoes(self):
        notes = {f"10_Model/{q.name}": q.read_text() for q in (ROOT / "testing/fixtures/charger-merge").glob("*.md")}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 1000})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("p => window.__ev['file-open']({ path: p, extension: 'md' })", "10_Model/CHG-1.md")
            pg.wait_for_selector("header >> text=CHG-1")
            pg.select_option("select.fn", label="Edit")
            pg.select_option("select.em", label="Merge")

            # the EA part number matches the BOM number: a confident match, ticked for us
            pg.click("button:has-text('Find matches')")
            pg.wait_for_selector("tr:has-text('CHG-1'):has-text('Charger'):has-text('PN')")
            self.assertTrue(pg.locator("input[aria-label='Alias Charger']").is_checked())
            pg.click("button:has-text('Mark ticked as aliases')")
            pg.wait_for_selector(".diff .add:has-text('aliasOf')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("p => /aliasOf: \\[\"\\[\\[CHG-1\\]\\]\"\\]/.test(window.__notes[p])", arg="10_Model/Charger.md")

            # the pair is listed; merging shows what is removed, then writes it
            pg.wait_for_selector("table.rl tr:has-text('Charger'):has-text('CHG-1') button:has-text('Merge')")
            pg.click("table.rl tr:has-text('Charger') button:has-text('Merge')")
            # the owner table: seven areas, every area defaults to keeping both
            pg.wait_for_selector("text=Who owns what")
            self.assertEqual(pg.locator("select[aria-label^='Owner of']").count(), 7)
            self.assertEqual(pg.locator("select[aria-label='Owner of Part facts']").input_value(), "both")
            self.assertEqual(pg.locator("select[aria-label='Owner of Structure']").input_value(), "both")
            self.assertEqual(pg.locator("select[aria-label='Owner of Interfaces and connections']").input_value(), "both")
            pg.click("button:has-text('Preview merge')")
            pg.wait_for_selector(".callout:has-text('retired after merging')")
            pg.click("button:has-text('Apply')")
            pg.wait_for_function("() => /status: Retired/.test(window.__notes['10_Model/Charger.md'] || '')")
            merged = pg.evaluate("p => window.__notes[p]", "10_Model/CHG-1.md")
            self.assertIn("port dcOut : OBJ_00001::DcPort;", merged)
            self.assertIn("## Former ids", merged)
            station = pg.evaluate("p => window.__notes[p]", "10_Model/Station.md")
            self.assertIn("[[CHG-1|Charger]]", station)
            self.assertIn("part charger : OBJ_00003::P_CHG_1;", station)

            # undo brings the retired note's content and every rewritten link back
            pg.click("button:has-text('Undo')")
            pg.wait_for_function("() => !/status: Retired/.test(window.__notes['10_Model/Charger.md'] || '')")
            self.assertIn("[[Charger]]", pg.evaluate("p => window.__notes[p]", "10_Model/Station.md"))
            b.close()
        self.assertEqual(errors, [])

    def test_indented_bom_folds_by_assembly_all_and_level_and_keeps_its_state(self):
        """D-0150, WKB-069: each assembly in the Structure table folds; Expand all, Collapse all and Show to level work; the state survives a redraw."""
        def note(i, title, kids=()):
            hp = "hasPart: [" + ", ".join(f'"[[{k}]]"' for k in kids) + "]\n" if kids else ""
            return f"10_Model/{title}.md", f"---\ntype: Object\nid: OBJ-0000{i}\nuid: 20261109000000{i}fold\nstatus: Draft\n{hp}tags: []\n---\n# {title}\n"
        notes = dict([note(1, "Top", ["A", "B", "C"]), note(2, "A", ["A1", "A2"]), note(3, "B", ["B1"]), note(4, "C"), note(5, "A1"), note(6, "A2"), note(7, "B1")])
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("p => { window.__files[p] = '{}'; window.__dirs['99_System/22_Views'] = 1; }", "99_System/22_Views/Workbench Preview 1.canvas")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("window.__ev['file-open']({ path: '10_Model/Top.md', extension: 'md' })")
            pg.wait_for_selector("header >> text=Top")
            pg.select_option("select.fn", label="Structure")
            pg.wait_for_selector("button:has-text('Expand all parts')")
            rows = lambda: pg.evaluate("[...document.querySelectorAll('details.sec')].find(d => d.textContent.startsWith('Structure of')).querySelectorAll('tbody tr').length")
            names = lambda: pg.evaluate("[...[...document.querySelectorAll('details.sec')].find(d => d.textContent.startsWith('Structure of')).querySelectorAll('tbody tr')].map(r => r.querySelector('.olc').textContent.replace(/[\\u25be\\u25b8]/g, '').replace(/\\(\\+\\d+\\)/, '').trim())")
            self.assertEqual(names(), ["Top", "A", "A1", "A2", "B", "B1", "C"], "everything is open to start with, as before")
            self.assertEqual(pg.locator("button.oltg").count(), 3, "the root, A and B can fold; leaves have no toggle")

            # fold one assembly
            pg.locator("button.oltg").nth(1).click()
            self.assertEqual(names(), ["Top", "A", "B", "B1", "C"])
            self.assertEqual(pg.locator("button.oltg").nth(1).get_attribute("aria-expanded"), "false")
            self.assertIn("(+2)", pg.locator("tbody tr").nth(1).inner_text(), "a folded row says how many lines it hides")
            self.assertIn("5 of 7 rows shown", pg.inner_text("div.row:has(button:has-text('Expand all parts'))"))

            # Collapse all, Expand all, Show to level
            pg.click("button:has-text('Collapse all parts')")
            self.assertEqual(names(), ["Top", "A", "B", "C"], "the note and its direct parts")
            pg.click("button:has-text('Expand all parts')")
            self.assertEqual(rows(), 7)
            pg.select_option("select[aria-label='Show down to level']", label="Level 1")
            self.assertEqual(rows(), 4)
            self.assertEqual(pg.evaluate("document.querySelector(\"select[aria-label='Show down to level']\").value"), "", "the picker goes back to its prompt")
            pg.select_option("select[aria-label='Show down to level']", label="Level 2 (all)")
            self.assertEqual(rows(), 7)

            # the folded state survives a redraw (the index re-reads) and the CSV still has every row
            pg.locator("button.oltg").nth(1).click()
            pg.evaluate("window.__plugin.openPanel()")
            pg.evaluate("window.__ev['file-open']({ path: '10_Model/A.md', extension: 'md' })")
            pg.wait_for_selector("header >> text=A")
            pg.evaluate("window.__ev['file-open']({ path: '10_Model/Top.md', extension: 'md' })")
            pg.wait_for_selector("header >> text=Top")
            self.assertEqual(names(), ["Top", "A", "B", "B1", "C"], "A is still folded after another note was shown and this one came back")
        self.assertEqual(errors, [])

    def test_main_window_structure_table_draws_a_system_of_over_a_thousand_rows(self):
        """A 1,207-row structure is accessible in the Workbench panel with paging and CSV export."""
        def note(i, title, kids=()):
            hp = "hasPart: [" + ", ".join(f'"[[{k}]]"' for k in kids) + "]\n" if kids else ""
            return f"10_Model/{title}.md", f"---\ntype: Object\nid: OBJ-{i:05d}\nuid: 202611090000{i:05d}big\nstatus: Draft\n{hp}tags: []\n---\n# {title}\n"
        notes, n, boards = {}, 1, [f"Board{a}" for a in range(6)]
        for a in range(6):
            kids = [f"P{a}-{k}" for k in range(200)]
            n += 1; k_, v_ = note(n, boards[a], kids); notes[k_] = v_
            for kk in kids:
                n += 1; k_, v_ = note(n, kk); notes[k_] = v_
        k_, v_ = note(1, "System", boards); notes[k_] = v_
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.set_default_timeout(30000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("p => { window.__files[p] = '{}'; window.__dirs['99_System/22_Views'] = 1; }", "99_System/22_Views/Workbench Preview 1.canvas")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.evaluate("window.__ev['file-open']({ path: '10_Model/System.md', extension: 'md' })")
            pg.wait_for_selector("header >> text=System")
            pg.select_option("select.fn", label="Structure")
            pg.wait_for_selector("text=Page 1 of 49")
            self.assertEqual(pg.evaluate("window.__leaves.main.length"), 0)
            tables = lambda: pg.evaluate("[...document.querySelectorAll('table')].map(t => t.querySelectorAll('tbody tr').length)")
            self.assertIn(25, tables())
            pg.locator("div.more:has-text('Page 1 of 49')").first.locator("xpath=..").locator("button:has-text('Next page')").click()
            pg.wait_for_selector("text=Page 2 of 49")
            self.assertTrue(pg.locator("button:has-text('Export CSV')").count())
            pg.evaluate("(() => { const bs = [...document.querySelectorAll('button')].filter(b => b.textContent === 'Collapse all parts'); bs[bs.length - 1].click(); })()")
            self.assertIn(7, tables(), "the system and its six boards remain accessible")

        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()


@unittest.skipIf(sync_playwright is None or not MAIN.exists(), "playwright or built plugin unavailable")
class KeywordsLens(unittest.TestCase):
    def test_keywords_lens_previews_a_word_and_applies_it_to_the_category_list_and_the_parts(self):
        import subprocess, json
        out = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", str(ROOT / "testing/oracles/make_bom_vault.ts")], capture_output=True, text=True, check=True).stdout
        notes = json.loads(out); errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 1000})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("window.__active = null; window.__plugin.openPanel()")
            enter_model_tools(pg)
            pg.wait_for_selector("text=No model note selected")
            pg.select_option("select.fn", label="Keywords (BOM categories)")
            pg.wait_for_selector("text=/\\d+ of \\d+ parts are Uncategorized/")
            pg.wait_for_selector("td b:has-text('WIDGET')")
            pg.select_option("select[aria-label='Category for WIDGET']", value="Bracket Mount")
            pg.wait_for_selector("text=/WIDGET → Bracket Mount: places 2 Uncategorized parts; would move 1 placed part/")
            pg.click("button:has-text('Apply')")
            pg.wait_for_selector("text=/Added WIDGET to Bracket Mount and set the category on 2 parts/")
            table = pg.evaluate("window.__notes['99_System/06_Config/BOM Categories.md']")
            self.assertRegex(table, r"(?m)^- Bracket Mount \[Mechanical\]: .*\bWIDGET\b")
            cats = pg.evaluate("() => Object.entries(window.__notes).filter(([p, t]) => /^partNumber: \"?P[0-9]/m.test(t) && /^bomCategory:/m.test(t)).map(([p, t]) => [/^partNumber: \"?(P\\d+)/m.exec(t)[1], /^bomCategory: (.*)$/m.exec(t)[1]])")
            self.assertEqual(sorted(c for c in cats if c[1] == "Bracket Mount"), [["P2", "Bracket Mount"], ["P3", "Bracket Mount"]])
            types = pg.evaluate("() => Object.entries(window.__notes).filter(([p]) => /\\/P[23]\\.md$/.test(p)).map(([p, t]) => (/^bomType: (.*)$/m.exec(t) || [])[1])")
            self.assertEqual(types, ["Mechanical", "Mechanical"])
            pg.click("button:has-text('Undo')")
            pg.wait_for_function("() => !/\\bWIDGET\\b/.test(window.__notes['99_System/06_Config/BOM Categories.md'] || '')", timeout=4000)
            self.assertEqual(errors, [])
            b.close()


    def test_transaction_recovery_eligibility_is_read_only_in_desktop_shell(self):
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 850})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("window.__notes = {}")
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            # Synthetic read-only desktop host: real bundled evidence parser and
            # command, no managed marker, no Git runner, no write capability.
            pg.evaluate("""() => {
              const id='TX-123-0123456789abcdef',root='/synthetic-vault',dir=root+'/_ops/Transactions/'+id;
              const files=window.__recoveryFiles={
                [dir+'/prepared.json']:JSON.stringify({meta:{id,actor:'fixture',context:'Synthetic',capability:'Fixture',at:'2026-12-07T00:00:00Z'},operations:[{path:'Parts/A.md',before:'before',after:'after'}]}),
                [root+'/Parts/A.md']:'after'
              };
              const dirs=()=>new Set([root,...Object.keys(files).flatMap(p=>{const out=[];while(p.lastIndexOf('/')>0){p=p.slice(0,p.lastIndexOf('/'));out.push(p);}return out;})]);
              const enc=new TextEncoder();
              const missing=()=>{const e=new Error('missing');e.code='ENOENT';throw e;};
              window.__hostModules={path:{join:(...p)=>p.join('/')},fs:{
                realpathSync:p=>p,
                lstatSync:p=>p in files?{isFile:()=>true,isDirectory:()=>false,isSymbolicLink:()=>false,size:enc.encode(files[p]).length}:dirs().has(p)?{isFile:()=>false,isDirectory:()=>true,isSymbolicLink:()=>false,size:0}:missing(),
                readdirSync:p=>[...new Set([...dirs(),...Object.keys(files)].filter(x=>x.startsWith(p+'/')).map(x=>x.slice(p.length+1).split('/')[0]))],
                readFileSync:p=>p in files?enc.encode(files[p]):missing(),
                openSync:()=>{throw Error('Inspection must not open write handles');},
                mkdirSync:()=>{throw Error('Inspection must not create folders');},
                writeFileSync:()=>{throw Error('Inspection must not write');}
              }};
              window.__app.vault.adapter.getBasePath=()=>root;
              window.__initialRecovery=JSON.stringify(files);
              window.__cmds['review-transaction-evidence'].callback();
            }""")
            pg.wait_for_selector("summary:has-text('TX-123-0123456789abcdef')")
            pg.locator("summary").filter(has_text="TX-123-0123456789abcdef").click()
            pg.get_by_role("button", name="Compare current targets").click()
            pg.wait_for_selector("text=Recovery eligibility: intended state matches")
            self.assertIn("Terminal recovery execution disabled", pg.locator("details").filter(has=pg.locator("summary", has_text="TX-123-0123456789abcdef")).inner_text())
            self.assertEqual(pg.evaluate("JSON.stringify(window.__recoveryFiles)"), pg.evaluate("window.__initialRecovery"))
            pg.evaluate("window.__recoveryFiles['/synthetic-vault/Parts/A.md']='external'")
            pg.get_by_role("button", name="Compare current targets").click()
            pg.wait_for_selector("text=Recovery eligibility: held")
            self.assertIn("Mixed, ambiguous or unexpected", pg.locator("details").filter(has=pg.locator("summary", has_text="TX-123-0123456789abcdef")).inner_text())
            self.assertEqual(pg.evaluate("Object.keys(window.__recoveryFiles).length"), 2)
            self.assertEqual(pg.get_by_role("button", name="Record observation (does not unblock)").count(), 1)
            self.assertEqual(pg.get_by_role("button", name="Accept after-state").count(), 0)
            b.close()
        self.assertEqual(errors, [])
