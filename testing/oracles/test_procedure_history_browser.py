"""Drive the built Workbench plugin through a Procedure revision in real Chromium against the fake Obsidian API.

Covers the visible path only: load exact Procedure, add a step, check sections, preview, Apply, history, Undo and
recovery or adoption of a hand-edited section, and a reviewed reference update. This is not actual Obsidian or Windows qualification."""
import os, pathlib, re, unittest

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None

from test_workbench_plugin import FAKE, MAIN, ROOT

VAULT = ROOT / "testing/fixtures/public-buck-example/vault"
NOTE = "Model/Ripple procedure.md"
HISTORY = "_ops/DefinitionHistory/20261225000000006publicexample/"


@unittest.skipIf(sync_playwright is None, "playwright not installed")
class ProcedureHistoryPanel(unittest.TestCase):
    def test_revision_history_undo_and_section_recovery(self):
        notes = {p.relative_to(VAULT).as_posix(): p.read_bytes().decode() for p in VAULT.rglob("*.md")}
        errors, chromium = [], pathlib.Path("/opt/pw-browsers/chromium")
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path=str(chromium) if chromium.is_file() else None)
            pg = b.new_page(viewport={"width": 1300, "height": 1000})
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.set_default_timeout(8000)
            pg.set_content("<body></body>")
            pg.evaluate("n => { window.__notes = n; }", notes)
            pg.evaluate(FAKE)
            pg.evaluate("code => window.__run(code)", MAIN.read_text())
            pg.evaluate("""Object.defineProperty(window.__plugin, "author", { get: () => "trainingauthor", set() {} })""")
            pg.evaluate("window.__plugin.openPanel()")
            pg.wait_for_function("() => window.__ev['file-open'] && window.__leaves.right[0]?.view?.app_ && window.__plugin.ix")
            pg.evaluate("p => window.__plugin.showEngineeringItem(p)", NOTE)
            pg.wait_for_function("p => window.__leaves.right[0].view.app_.selected() === p", arg=NOTE)
            note = lambda p=NOTE: pg.evaluate("p => window.__notes[p]", p)
            kept = lambda: sorted(p for p in pg.evaluate("Object.keys(window.__notes)") if p.startswith(HISTORY))
            field = lambda label: pg.locator(f".mdfl [aria-label='{label}']").first

            def section(i):
                s = pg.locator(".mdfl details.fs").nth(i)
                if s.get_attribute("open") is None:
                    s.locator("summary").first.click()
                return pg.locator(".mdfl details.fs").nth(i)

            def submit(i):
                section(i).locator(".subrow input[type=checkbox]").check()
                pg.wait_for_function("i => document.querySelectorAll('.mdfl details.fs')[i].querySelector('summary .chip.ok')", arg=i)

            def revise(action):
                pg.get_by_label("Choose a flow").select_option("VCS")
                pg.get_by_role("button", name="Start work", exact=True).click()
                pg.wait_for_selector(".mdfl .fhd")
                section(0)
                field("Reason type").select_option("Other")
                field("Reason statement").fill("Training exercise only")
                section(1)
                field("Definition type").select_option("Procedure")
                section(1)
                field("Action").select_option("Revise existing definition")
                section(1)
                pg.get_by_role("button", name="Load exact Procedure for revision").click()
                pg.wait_for_selector("text=history basis")
                section(2)
                section(2).get_by_role("button", name="Add row").first.click()
                cell = lambda label: pg.locator(".mdfl details.fs").nth(2).locator(f"input[aria-label='{label}']").last
                for label, v in (("Action", action), ("Expected condition", "Observed"), ("Prerequisite / dependency", "None"), ("Evidence / measurement", "Note")):
                    cell(label).fill(v)
                return re.findall(r"step-\d{4}", section(2).inner_text())[-1]

            def finish():
                section(3)
                for f in pg.locator(".mdfl details.fs").nth(3).locator("textarea").all():
                    if f.is_visible() and not f.input_value():
                        f.fill("Training reviewer; unqualified")
                for f in pg.locator(".mdfl details.fs").nth(3).locator("input[type=text], input:not([type])").all():
                    if f.is_visible() and not f.input_value():
                        f.fill("Training reviewer")
                field("Next action").select_option("Review native draft definition")
                for i in range(4):
                    submit(i)
                section(3)
                pg.wait_for_timeout(2500)  # the panel redraws once the saved record is indexed, which closes an open preview
                pg.get_by_role("button", name=re.compile("Preview native Draft")).click()

            shot = os.environ.get("MDSE_SHOTS")
            snap = lambda n: shot and pg.screenshot(path=f"{shot}/{n}.png", full_page=True)
            original = note()
            self.assertEqual(revise("Record unresolved limit"), "step-0004")
            snap("1-revise")
            finish()
            pg.wait_for_selector("text=Apply also records version 1")
            snap("2-preview")
            pg.get_by_label("I reviewed the exact draft wording and source").check()
            pg.get_by_role("button", name=re.compile("Apply reviewed Draft")).click()
            pg.wait_for_function("p => window.__notes[p].includes('step-0004')", arg=NOTE)
            self.assertEqual(kept(), [HISTORY + "v0001.md"])
            pg.get_by_role("button", name="Undo", exact=True).first.click()
            pg.wait_for_function("([p, t]) => window.__notes[p] === t", arg=[NOTE, original])
            self.assertEqual(kept(), [HISTORY + "v0001.md", HISTORY + "v0002.md"])
            # The undone member stays reserved, so the next proposal starts after it.
            pg.wait_for_timeout(2500)
            self.assertEqual(revise("Second attempt"), "step-0005")
            finish()
            pg.get_by_label("I reviewed the exact draft wording and source").check()
            pg.get_by_role("button", name=re.compile("Apply reviewed Draft")).click()
            pg.wait_for_function("p => window.__notes[p].includes('step-0005')", arg=NOTE)
            good = note()
            pg.evaluate("([p, t]) => { window.__notes[p] = t; window.__plugin.files.set(p, t); }", [NOTE, good.replace("Second attempt", "Hand edit")])
            pg.get_by_label("Choose a flow").select_option("VCS")
            pg.get_by_role("button", name="Start work", exact=True).click()
            pg.wait_for_selector(".mdfl .fhd")
            section(1)
            field("Definition type").select_option("Procedure")
            pg.wait_for_timeout(2500)  # a pending panel refresh can close the section
            section(1)
            pg.wait_for_selector("text=changed outside the reviewed revision path")
            snap("3-modified")
            pg.get_by_role("button", name="Review restoring the retained section").click()
            pg.get_by_role("button", name="Apply reviewed recovery").click()
            pg.wait_for_function("([p, t]) => window.__notes[p] === t", arg=[NOTE, good])
            # The same kind of edit can be adopted after review; the note itself is not written.
            edited = good.replace("Second attempt", "Hand edit")
            pg.wait_for_timeout(2500)
            pg.evaluate("([p, t]) => { window.__notes[p] = t; window.__plugin.files.set(p, t); }", [NOTE, edited])
            pg.get_by_label("Choose a flow").select_option("VCS")
            pg.get_by_role("button", name="Start work", exact=True).click()
            pg.wait_for_selector(".mdfl .fhd")
            section(1)
            field("Definition type").select_option("Procedure")
            pg.wait_for_timeout(2500)
            section(1)
            pg.get_by_role("button", name="Review adopting this edit").click()
            pg.wait_for_selector("text=Record a reason for adopting this edit")
            pg.get_by_label("Reason for adopting this edit").fill("Wording corrected by hand")
            pg.get_by_role("button", name="Review adopting this edit").click()
            adopt = pg.get_by_role("button", name="Adopt reviewed edit")
            self.assertTrue(adopt.is_disabled())
            pg.get_by_label("I reviewed the exact outside edit").check()
            snap("4-adopt")
            adopt.click()
            pg.wait_for_function("p => p in window.__notes", arg=HISTORY + "v0004.md")
            self.assertEqual(note(), edited)
            self.assertIn("Wording corrected by hand", note(HISTORY + "v0004.md"))
            # A referenced note changes: revision is blocked until both versions are compared and the pin is updated.
            setup = "Model/Bench setup.md"
            old, changed = notes[setup], notes[setup] + "\nNew connector fitted.\n"
            put = "([p, t]) => { window.__notes[p] = t; window.__plugin.files.set(p, t); }"

            def reopen():
                pg.wait_for_timeout(2500)
                pg.get_by_label("Choose a flow").select_option("VCS")
                pg.get_by_role("button", name="Start work", exact=True).click()
                pg.wait_for_selector(".mdfl .fhd")
                section(1)
                field("Definition type").select_option("Procedure")
                pg.wait_for_timeout(2500)
                section(1)

            def update_reference():
                pg.get_by_label("Why the Procedure still applies").fill("Connector only; steps unaffected")
                pg.get_by_role("button", name="Review updating this reference").click()
                button = pg.get_by_role("button", name="Update reviewed reference")
                self.assertTrue(button.is_disabled())
                self.assertEqual(pg.locator("pre").filter(has_text=re.compile(r"^New connector fitted\.$")).count(), 1)
                pg.get_by_label("I compared both versions of the referenced note").check()
                snap("5-reference")
                button.click()

            pg.evaluate(put, [setup, changed])
            reopen()
            pg.wait_for_selector("text=A note this Procedure refers to has changed: " + setup)
            pg.get_by_role("button", name="Review updating this reference").click()
            pg.wait_for_selector("text=Record why the Procedure still applies")
            update_reference()
            pg.wait_for_function("p => p in window.__notes", arg=HISTORY + "v0005.md")
            self.assertIn("Connector only", note(HISTORY + "v0005.md"))
            pg.wait_for_timeout(2500)
            self.assertEqual(revise("After the reference update"), "step-0006")
            # Without retained text, only the exact backup copy is accepted.
            for p in kept():
                pg.evaluate("p => { delete window.__notes[p]; window.__plugin.files.delete(p); }", p)
            pg.evaluate(put, [NOTE, notes[NOTE]])
            reopen()
            copy = pg.get_by_label("Earlier copy of the changed note")
            copy.set_input_files({"name": "Bench setup.md", "mimeType": "text/markdown", "buffer": changed.encode()})
            pg.wait_for_selector("text=This file is not the version the Procedure recorded")
            copy.set_input_files({"name": "Bench setup.md", "mimeType": "text/markdown", "buffer": old.encode()})
            pg.wait_for_selector("text=This is the exact version the Procedure recorded")
            update_reference()
            pg.wait_for_function("p => p in window.__notes", arg=HISTORY + "v0001.md")
            self.assertEqual(note(setup), changed)
            for p, text in notes.items():
                if p not in (NOTE, setup):
                    self.assertEqual(note(p), text, p)
            b.close()
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
