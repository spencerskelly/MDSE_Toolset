"""What the engineer sees after an action in a long form, in the built plugin at sidebar width (Obsidian stand-in)."""
import json, pathlib, subprocess, unittest

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None
from test_workbench_plugin import FAKE, MAIN, ROOT, start_flow

MODEL = ROOT / "testing/fixtures/public-buck-example/vault/Model"


@unittest.skipIf(sync_playwright is None or not MAIN.exists(), "playwright or built plugin unavailable")
class FlowResponses(unittest.TestCase):
    def setUp(self):
        self.pw = sync_playwright().start()
        chrome = "/opt/pw-browsers/chromium"
        self.browser = self.pw.chromium.launch(executable_path=chrome if pathlib.Path(chrome).is_file() else None)
        self.errors = []

    def tearDown(self):
        self.browser.close()
        self.pw.stop()
        self.assertEqual(self.errors, [])

    def panel(self, target, flow, extra=None):
        notes = {f"Model/{p.name}": p.read_text(encoding="utf-8") for p in MODEL.glob("*.md")} | (extra or {})
        pg = self.browser.new_page(viewport={"width": 420, "height": 700})
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        pg.set_default_timeout(8000)
        pg.set_content("<body></body>")
        pg.evaluate("n => { window.__notes = n; }", notes)
        pg.evaluate(FAKE)
        pg.evaluate("window.__files['.vault.yaml'] = 'author: skellyspencer'")
        pg.evaluate("code => window.__run(code)", MAIN.read_text(encoding="utf-8"))
        pg.evaluate("window.__plugin.openPanel()")
        pg.get_by_role("button", name="My work", exact=True).wait_for()
        if target:
            pg.evaluate("p => { window.__active = p; window.__ev['file-open']({ path: p, extension: 'md' }); }", target)
            pg.wait_for_timeout(300)
        start_flow(pg, flow)
        return pg

    def in_view(self, pg, locator):
        box = locator.bounding_box()
        self.assertIsNotNone(box)
        self.assertGreaterEqual(box["y"], 0)
        self.assertLessEqual(box["y"] + box["height"], pg.viewport_size["height"])

    def test_a_refused_section_explains_itself_beside_the_tick_and_on_each_field(self):
        pg = self.panel("Model/Example regulator.md", "ISS")
        sec = pg.locator(".mdfl details.fs").nth(3)
        sec.locator("summary").first.click()
        tick = sec.locator(".subrow input[type=checkbox]")
        tick.scroll_into_view_if_needed()
        tick.click()
        alert = sec.locator("[role=alert]")
        self.assertIn("What will be done", alert.inner_text())
        self.in_view(pg, alert)
        owner = sec.get_by_label("Resolution owner", exact=True)
        self.assertEqual(owner.get_attribute("aria-invalid"), "true")
        owner.fill("An engineer")
        self.assertIsNone(owner.get_attribute("aria-invalid"), "the mark clears as soon as the field is filled")
        self.assertEqual(sec.get_by_label("Target date", exact=True).get_attribute("type"), "date")

    def test_a_message_from_a_button_low_in_the_form_stays_in_view(self):
        pg = self.panel(None, "NEW")
        button = pg.get_by_role("button", name="Preview governed draft")
        button.scroll_into_view_if_needed()
        button.click()
        note = pg.locator(".mdfl .fnote")
        for field in ("New description", "Object role", "Why this is a new definition", "Duplicate / reuse review completed"):
            self.assertIn(field, note.inner_text())
        self.in_view(pg, note)
        note.get_by_role("button", name="Dismiss message").click()
        self.assertEqual(note.count(), 0)

    def test_the_first_field_comes_before_an_unchanged_comparison(self):
        for flow, target in (("RQD", "Model/Output regulation.md"), ("FME", "Model/Input filter fault.md"), ("VCS", "Model/Regulation procedure.md"), ("TPL", "Model/Example regulator.md")):
            with self.subTest(flow=flow):
                pg = self.panel(target, flow)
                fold = pg.locator(".mdfl details.ctx")
                self.assertFalse(fold.evaluate("d => d.open"))
                self.assertIn("unchanged since this draft started", fold.locator("summary").first.inner_text())
                self.in_view(pg, pg.get_by_label("Reason type", exact=True))
                pg.evaluate("p => { window.__notes[p] += '\\nEdited.\\n'; window.__ev['vault:modify']?.({ path: p, extension: 'md' }); }", target)
                pg.wait_for_timeout(200)
                pg.evaluate("window.__leaves.right[0].view.app_.refresh()")
                pg.wait_for_function("() => document.querySelector('.mdfl details.ctx')?.open === true")
                self.assertIn("changed or unavailable", fold.locator("summary").first.inner_text())
                pg.close()

    def test_change_offers_a_part_search_when_the_selected_item_has_no_number(self):
        out = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", str(ROOT / "testing/oracles/make_bom_vault.ts")], capture_output=True, text=True, check=True).stdout
        pg = self.panel("Model/Example regulator.md", "CHG", json.loads(out))
        pg.get_by_role("button", name="Capture exact target").click()
        self.in_view(pg, pg.locator(".mdfl .fnote"))
        pg.get_by_label("Find the part to change", exact=True).fill("P1")
        pg.get_by_role("button", name="Change this part").first.click()
        pg.get_by_role("button", name="Capture exact target").click()
        pg.locator(".mdfl >> text=2. Prepare change proposal").wait_for()


if __name__ == "__main__":
    unittest.main()
