"""Change resolution panel (WKB-084) in a real Chromium, from the built Workbench page (tools/workbench/dist/mdse_workbench.html).

The host is a test double holding notes, import records and resolutions in the page; the panel, the item logic and the
note edits are the built code. Checks: selecting opens the note, both views, filters, Keep/Accept, bulk Accept rule, state."""
import json, pathlib, unittest

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None

ROOT = pathlib.Path(__file__).resolve().parents[2]
HTML = ROOT / "tools/workbench/dist/mdse_workbench.html"

NOTE = "---\nuid: U1\ndescription: RES 10K\n---\n# 123\n\n> [!flagConflict] Import IMP-261210-100000-patexample: 2 value(s) to review\n> Source: `B.xlsx`. Not changed by the import; resolve in the Workbench review.\n> - DESCRIPTION: `RES 10K` → `RES 10K 1%`\n> - LINE_CHANGED usage:1: `part a : X [2];` → `part a : X [3];`\n\n\n\n## Source: EA\n\n- BOM source: x\n\n## SysML v2\n```sysml\npart def P {\n        part a : X [2];\n}\n```\n"
NOTE2 = "---\nuid: U2\ndescription: CAP 1U\n---\n# 456\n\n> [!flagConflict] Import IMP-261210-100000-patexample: 1 value(s) to review\n> Source: `B.xlsx`. Not changed by the import; resolve in the Workbench review.\n> - DESCRIPTION: `CAP 1U` → `CAP 1UF`\n\n\n\n## Source: EA\n"
RECEIPT = {"schema": 3, "importId": "IMP-261210-100000-patexample", "actor": "patexample", "at": "2026-12-10T10:00:00", "tool": "0.20.78", "vaultMode": "sharepoint",
           "sources": [{"kind": "bom", "name": "B.xlsx", "sha256": "a" * 64}], "written": ["BOM/123.md", "BOM/456.md"], "held": [],
           "entries": [
               {"path": "BOM/123.md", "uid": None, "field": "DESCRIPTION", "action": "review", "previous": "RES 10K", "imported": "RES 10K 1%", "previousSource": "earlier-import", "at": None, "detail": "description"},
               {"path": "BOM/123.md", "uid": None, "field": "LINE_CHANGED usage:1", "action": "review", "previous": "        part a : X [2];", "imported": "        part a : X [3];", "previousSource": "edited", "at": None, "detail": "quantity"},
               {"path": "BOM/456.md", "uid": None, "field": "DESCRIPTION", "action": "review", "previous": "CAP 1U", "imported": "CAP 1UF", "previousSource": "earlier-import", "at": None, "detail": "description"}]}

HOST = """([note, note2, receipt]) => {
  window.__notes = {'BOM/123.md': note, 'BOM/456.md': note2}; window.__opened = []; window.__resolutions = []; window.__state = {};
  const root = document.createElement('div'); root.id = 'cr'; document.body.replaceChildren(root);
  window.__mount = () => WB.mountChangeResolution(document.getElementById('cr'), {
    load: async () => WB.loadChangeItems([{path: '_ops/ImportReceipts/' + receipt.importId + '.json', text: JSON.stringify(receipt)}], new Map(Object.entries(window.__notes)), window.__resolutions),
    openNote: (p) => window.__opened.push(p),
    resolve: async (item, choice, value, comment) => { window.__notes[item.path] = WB.planResolution(window.__notes[item.path], item, choice, value ?? undefined);
      window.__resolutions.push({text: JSON.stringify(WB.resolutionRecord(item, choice, value, comment)), author: 'patexample', at: new Date().toISOString()}); return 'Resolved ' + item.field; },
    loadState: () => window.__state, saveState: (s) => { window.__state = s; } });
  window.__mount(); return true; }"""


@unittest.skipIf(sync_playwright is None, "playwright not installed")
class ChangeResolutionBrowser(unittest.TestCase):
    def test_views_selection_resolution_and_bulk_rule(self):
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/wb.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/wb.html")
            pg.evaluate(HOST, [NOTE, NOTE2, RECEIPT])
            pg.wait_for_function("document.querySelector('#cr [role=status]').textContent.includes('item(s)')")
            self.assertIn("3 item(s) · 2 note(s)", pg.inner_text("#cr [role=status]"))
            # selecting an item opens its note and states the issue with a resolution selector
            pg.click("#cr >> text=LINE_CHANGED usage:1 · open")
            self.assertEqual(pg.evaluate("window.__opened"), ["BOM/123.md"])
            detail = pg.inner_text("#cr")
            self.assertIn("Existing value", detail); self.assertIn("edited in the vault", detail); self.assertIn("Imported value", detail)
            self.assertTrue(pg.is_visible("#cr select[aria-label=Resolution]"))
            # keep existing: the note keeps its value, the bullet goes, the next open item is selected
            pg.select_option("#cr select[aria-label=Resolution]", "keep"); pg.click("#cr >> text=Apply resolution")
            pg.wait_for_function("document.querySelector('#cr [role=status]').textContent.includes('2 item(s)')")
            note = pg.evaluate("window.__notes['BOM/123.md']")
            self.assertIn("part a : X [2];", note); self.assertNotIn("LINE_CHANGED usage:1:", note); self.assertIn("1 value(s) to review", note)
            # change-type view: both descriptions came from an earlier import, so bulk Accept is offered
            pg.select_option("#cr select[aria-label=View]", "type")
            self.assertIn("1 change type(s)", pg.inner_text("#cr [role=status]"))
            pg.click("#cr >> text=Accept imported for all 2")
            pg.wait_for_function("document.querySelector('#cr [role=status]').textContent.includes('0 item(s)') || document.querySelector('#cr').textContent.includes('Nothing open')")
            self.assertIn("description: RES 10K 1%", pg.evaluate("window.__notes['BOM/123.md']"))
            self.assertIn("description: CAP 1UF", pg.evaluate("window.__notes['BOM/456.md']"))
            self.assertNotIn("[!flagConflict]", pg.evaluate("window.__notes['BOM/456.md']"))
            self.assertEqual(len(pg.evaluate("window.__resolutions")), 3)
            # resolved items are listed under Resolved, with who resolved them; the filter is kept
            pg.select_option("#cr select[aria-label=Status]", "resolved")
            self.assertIn("by patexample", pg.inner_text("#cr"))
            self.assertEqual(pg.evaluate("window.__state.status"), "resolved"); self.assertEqual(pg.evaluate("window.__state.view"), "type")
            pg.evaluate("window.__mount()")
            pg.wait_for_function("document.querySelector('#cr select[aria-label=View]').value === 'type'")
            self.assertEqual(pg.input_value("#cr select[aria-label=Status]"), "resolved")
            b.close()
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
