"""Run the built Testbench plugin (tools/testbench/dist/plugin/main.js) in a real Chromium against the fake Obsidian API
of test_workbench_plugin.py. Not real Obsidian; phone capture needs Node's http module and is tested in
tools/testbench/test/testbench.test.ts instead."""
import base64, pathlib, unittest

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None

from test_workbench_plugin import FAKE

ROOT = pathlib.Path(__file__).resolve().parents[2]
MAIN = ROOT / "tools/testbench/dist/plugin/main.js"

# Synthetic notes only (DAT-002).
REQ = """---
type: Requirement
subtype: functional
id: REQ-00001
uid: uR1
status: Draft
primarySymbol: R1::Fault_report
---
# Fault report

The unit shall report a fault within 2 s.

## SysML v2

```sysml
package R1 {
 requirement def Fault_report;
}
```
"""
CASE = """---
type: Verification
subtype: test
id: VER-00001
uid: uV1
status: Draft
primarySymbol: V1::Fault_timing
---
# Fault timing

1. Power the unit at 48 V. Expected: green LED
2. Short the sense input -> fault reported within 2 s

## SysML v2

```sysml
package V1 {
 verification def Fault_timing {
  requirement r : R1::Fault_report;
  objective o {
   verify r;
  }
 }
}
```
"""
# 1x1 PNG
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
EXTRA = r"""
window.__app.vault.createBinary = async (p, b) => { if (p in window.__files) throw new Error('exists ' + p); window.__files[p] = new Uint8Array(b); return { path: p }; };
window.__app.vault.adapter.list = async (d) => ({ files: [...new Set([...Object.keys(window.__files), ...Object.keys(window.__bin || {})])].filter((f) => f.slice(0, f.lastIndexOf('/')) === d), folders: [] });
window.__mtimes = {};
window.__app.vault.adapter.stat = async (p) => { const t = (window.__mtimes[p] ||= Date.now()); return { type: 'file', size: (window.__files[p] || '').length, mtime: t, ctime: t }; };
window.__app.vault.adapter.getResourcePath = (p) => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
// Synthetic legacy desktop filesystem reads for the shared evidence gate.
// No production capability override and no fake durable write path.
const root = '/synthetic-desktop-vault';
window.__app.vault.adapter.getBasePath = () => root;
const relative = p => { if (p === root) return ''; if (!p.startsWith(root + '/')) throw Error('outside fixture'); return p.slice(root.length+1); };
const entries = () => [...new Set([...Object.keys(window.__dirs), ...Object.keys(window.__files), ...Object.keys(window.__notes), ...Object.keys(window.__bin || {})])];
const value = p => window.__notes[p] ?? window.__files[p] ?? window.__bin?.[p];
const asBytes = v => typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v);
const stat = p => {
 const r = relative(p), isDir = r === '' || r in window.__dirs, v = value(r);
 if (!isDir && v === undefined) { const e = Error('missing ' + r); e.code = 'ENOENT'; throw e; }
 return { isDirectory:()=>isDir, isFile:()=>!isDir, isSymbolicLink:()=>false, size:isDir?0:asBytes(v).length };
};
window.__hostModules = {
 path: {join:(...p)=>p.join('/').replace(/\/+/g,'/')},
 fs: {realpathSync:p=>p, lstatSync:stat,
      readdirSync:p=>{const r=relative(p),prefix=r?r+'/':'';return [...new Set(entries().filter(x=>x.startsWith(prefix)&&x!==r).map(x=>x.slice(prefix.length).split('/')[0]).filter(Boolean))];},
      readFileSync:(p,encoding)=>{const r=relative(p),v=value(r);if(v===undefined)throw Error('missing '+r);return encoding==='utf8'?new TextDecoder().decode(asBytes(v)):asBytes(v);}}
};
const rb = window.__app.vault.adapter.readBinary;
window.__app.vault.adapter.readBinary = async (p) => { if (p in window.__files) { const v = window.__files[p]; return typeof v === 'string' ? new TextEncoder().encode(v).buffer : v.buffer; } return rb(p); };
undefined;
"""


@unittest.skipIf(sync_playwright is None or not MAIN.exists(), "playwright or built plugin unavailable")
class TestbenchPlugin(unittest.TestCase):
    def test_plan_start_run_capture_evidence_and_submit_a_report(self):
        notes = {"10_Model/Fault report.md": REQ, "10_Model/Fault timing.md": CASE}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(viewport={"width": 1200, "height": 1000})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(10000)
            pg.route("https://mdse.test/fixture", lambda r: r.fulfill(status=200, content_type="text/html", body="<body></body>"))
            pg.goto("https://mdse.test/fixture")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate(EXTRA)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'; window.__files['Inbox/scope-ch1.csv'] = 'Model,SYNTH\\nSample Interval,1e-06\\nTime,CH1\\n0,0.1\\n1e-06,3.3\\n'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.wait_for_function("() => window.__plugin.ix && window.__plugin.db")
            pg.evaluate("window.__plugin.settings.inboxFolder = 'Inbox'; window.__plugin.settings.testedBy = 'Synthetic Tester'")
            pg.evaluate("window.__plugin.open()")
            pg.wait_for_selector(".mdtb >> text=Test cases (1)")
            self.assertIn("REQ-00001", pg.inner_text(".mdtb"))
            pg.get_by_role("button", name="Start run").click()
            pg.wait_for_selector(".mdtb .bar >> text=TRP-")
            run_id = pg.evaluate("document.querySelector('.mdtb .bar b').textContent")
            self.assertRegex(run_id, r"^TRP-\d{4}-0001$")
            # setup: unit, then a dropped/picked photo on the setup
            pg.get_by_role("button", name="Setup", exact=True).click()
            for label, value in (("Unit serial number *", "SN-TEST-001"), ("Hardware rev *", "B"), ("Firmware version *", "1.0.0")):
                inp = pg.locator(f".mdtb input[aria-label='{label}']")
                inp.fill(value)
            pg.locator(".mdtb .ev input[type=file]").first.set_input_files(files=[{"name": "bench.png", "mimeType": "image/png", "buffer": PNG}])
            pg.wait_for_function("() => Object.keys(window.__files).some(k => /^Test Reports\\/TRP-\\d{4}-0001\\/setup-bench\\.png$/.test(k))")
            # step 1: from the numbered list in the case note, Pass, a scope CSV from the capture inbox
            pg.get_by_role("button", name="1", exact=True).click()
            self.assertIn("Power the unit at 48 V", pg.inner_text(".mdtb .step"))
            self.assertIn("green LED", pg.inner_text(".mdtb .step"))
            pg.locator(".mdtb .step .res button.Pass").click()
            # the inbox is polled every 4 s; a poll with nothing new must not rebuild the form under the cursor
            measured = pg.locator(".mdtb .step input[aria-label='Measured']")
            measured.click(); measured.type("Green")
            pg.evaluate("window.__measured = document.activeElement")
            pg.wait_for_timeout(9000)
            self.assertTrue(pg.evaluate("window.__measured.isConnected && document.activeElement === window.__measured"), "typing survives inbox polls")
            measured.type(", steady")
            self.assertEqual(measured.input_value(), "Green, steady")
            pg.get_by_role("button", name="📥 Inbox (1)").click()
            pg.get_by_role("button", name="Attach to step 1").click()
            pg.wait_for_function("() => Object.keys(window.__files).some(k => /step-01-scope-ch1\\.csv$/.test(k))")
            self.assertIn("2 rows", pg.inner_text(".mdtb .step .thumbs"))
            pg.get_by_role("button", name="Next step →").click()
            pg.locator(".mdtb .step .res button.Pass").click()
            pg.get_by_role("button", name="Conclusion →").click()
            pg.locator(".mdtb select[aria-label='Overall result']").select_option("Pass")
            pg.locator(".mdtb .card").get_by_role("button", name="Submit report").click()
            path = f"Test Reports/{run_id}/{run_id}.md"
            pg.wait_for_function("p => window.__notes[p]", arg=path)
            pg.wait_for_function("() => Object.keys(window.__files).filter(p => p.endsWith('/receipt.json')).length === 3")
            report = pg.evaluate("p => window.__notes[p]", path)
            self.assertEqual(pg.evaluate("Object.keys(window.__files).filter(p => p.endsWith('/after.bin')).length"), 2)
            for text in (f"mdseTestReport: {run_id}", 'result: "Pass"', 'unitSerial: "SN-TEST-001"', "![[Test Reports/", "setup-bench.png|700]]", "| CH1 | 0.1 | 3.3 |", "## Evidence files"):
                self.assertIn(text, report)
            self.assertNotIn("\nuid:", report.split("\n---")[0])
            for k, v in notes.items():
                self.assertEqual(pg.evaluate("p => window.__notes[p]", k), v, "Testbench never edits a model note")
            pg.wait_for_function("() => window.__bin && window.__bin['.mdse/testbench.db'] && window.__plugin.db.all(\"SELECT result FROM runs\").length === 1", timeout=15000)
            self.assertEqual(pg.evaluate("window.__plugin.db.all('SELECT result, steps_pass, attachments FROM runs')"), [{"result": "Pass", "steps_pass": 2, "attachments": 2}])
            # back in Plan, the case shows its last result
            pg.get_by_role("button", name="Plan", exact=True).click()
            pg.wait_for_selector(".mdtb >> text=Pass · ")
            # The read-only command verifies a retained checkpoint and exposes kept rows only.
            pg.evaluate("window.__cmds['local-db-recovery'].callback()")
            pg.wait_for_selector(".fake-modal select")
            pg.get_by_role("button", name="Inspect checkpoint", exact=True).click()
            checkpoint = pg.locator(".fake-modal details").filter(has=pg.locator("summary", has_text="Full verified checkpoint JSON"))
            checkpoint.locator("summary").click()
            export = checkpoint.locator("textarea").input_value()
            self.assertEqual(pg.get_by_role("button", name="Restore this missing run").count(), 0, "submitted run is not restored over its report")
            import json
            recovered = json.loads(export)
            self.assertEqual(recovered["database"], ".mdse/testbench.db")
            self.assertEqual([t["name"] for t in recovered["tables"]], ["drafts"])
            self.assertRegex(recovered["sha256"], r"^[a-f0-9]{64}$")
            b.close()
        self.assertEqual(errors, [])

    def test_a_write_compares_inside_the_write_and_keeps_an_edit_made_after_the_read(self):
        """ADP-006: the file is compared with what the plan was built from at the moment it is written."""
        notes = {"10_Model/Fault report.md": REQ, "10_Model/Fault timing.md": CASE, "Test Reports/R.md": "planned from this\n"}
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/fixture", lambda r: r.fulfill(status=200, content_type="text/html", body="<body></body>"))
            pg.goto("https://mdse.test/fixture")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE); pg.evaluate(EXTRA)
            pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.wait_for_function("() => window.__plugin.ix && window.__plugin.db")
            # someone edits the file just before the plugin's write reaches it
            msg = pg.evaluate("""async () => {
              const v = window.__plugin.app.vault, proc = v.process.bind(v);
              v.process = async (f, fn) => { if (f.path === 'Test Reports/R.md') window.__notes[f.path] = 'edited by someone else\\n'; return proc(f, fn); };
              try { await window.__plugin.applyPlan({ summary: 's', problems: [], writes: [{ path: 'Test Reports/R.md', before: 'planned from this\\n', after: 'new report\\n' }] }); return 'written'; }
              catch (e) { return String(e.message || e); } finally { v.process = proc; }
            }""")
            self.assertIn("changed since it was read", msg)
            self.assertEqual(pg.evaluate("Object.keys(window.__files).filter(p => p.endsWith('/prepared.json')).length"), 1)
            self.assertEqual(pg.evaluate("Object.keys(window.__files).filter(p => p.endsWith('/receipt.json')).length"), 0)
            blocked = pg.evaluate("""async () => { try { await window.__plugin.applyPlan({summary:'retry',problems:[],writes:[{path:'Test Reports/other.md',before:null,after:'new'}]}); return 'written'; } catch(e){return e.message;} }""")
            self.assertIn("Workspace integrity held", blocked)
            self.assertIn("Terminal receipt missing or invalid", blocked)
            self.assertEqual(pg.evaluate("window.__notes['Test Reports/R.md']"), "edited by someone else\n")
            b.close()
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
