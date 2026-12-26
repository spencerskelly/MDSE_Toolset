"""DEC-043: a file confirmed complete for an existing revision may change and remove its BOM lines; nothing else may."""
import json
import pathlib
import tempfile
import unittest

from test_importer_browser import BOM_TSV, HTML, SEED, sync_playwright

LINE = "tbody[data-cat={}] select.decision"
EXTRA = "85001-002\t-N\t99\tCABLE ASSY\tbuy\tPRODUCTIONPREPARATION\t5\t09999\tA\t01\tNEW GROMMET\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t1\tea\t85001-002-N99\n"


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class BomScopeBrowser(unittest.TestCase):
    def test_lines_are_replaced_only_after_the_file_is_confirmed_complete(self):
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            v1 = pathlib.Path(d) / "bom1.tsv"; v1.write_text(BOM_TSV + EXTRA)
            v2 = pathlib.Path(d) / "bom2.tsv"; v2.write_text(BOM_TSV.replace("\t2\tea\t", "\t3\tea\t"))   # line 5 gone, a quantity 2 -> 3
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.on("dialog", lambda x: x.accept())
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave"); pg.evaluate(SEED)
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")

            def choose(path):
                pg.wait_for_function("!document.querySelector('main').inert")
                pg.set_input_files("#bomFile", str(path)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('" + path.name + "')")

            def scan():
                pg.click("#bomScan"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Nothing has been written')")

            choose(v1); pg.uncheck("#toolUpd"); pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Wrote')")
            original = pg.evaluate("window.__readPart('85001-002 -N')"); self.assertIn("09999", original)
            choose(v2); scan()
            self.assertTrue(pg.is_visible("#bomConfirmPanel")); self.assertIn("85001-002 | -N", pg.inner_text("#bomConfirmList"))
            self.assertIn("1 changed, 1 no longer listed", pg.inner_text("#bomConfirmList"))
            self.assertTrue(pg.is_disabled("#bomConfirm"), "nothing is ticked for the user")
            for cat in ("LINE_CHANGED", "LINE_REMOVED"):
                self.assertEqual(pg.input_value(LINE.format(cat)), "review")
            pg.check("#bomConfirmList input"); self.assertEqual(pg.input_value(LINE.format("LINE_CHANGED")), "review", "a tick alone changes nothing")
            pg.click("#bomConfirm"); pg.wait_for_function("document.getElementById('bomConfirmStatus').textContent.startsWith('Confirmed for 1')")
            for cat in ("LINE_CHANGED", "LINE_REMOVED"):
                self.assertEqual(pg.input_value(LINE.format(cat)), "approve")
            pg.uncheck("#bomConfirmList input"); self.assertEqual(pg.input_value(LINE.format("LINE_REMOVED")), "review", "clearing the tick withdraws the confirmation")
            pg.check("#bomConfirmList input"); pg.click("#bomConfirm"); pg.wait_for_function("document.getElementById('bomConfirmStatus').textContent.startsWith('Confirmed for 1')")
            self.assertIn("2 confirmed line change(s)", pg.inner_text("#bomApply"))
            with pg.expect_download() as got:
                pg.click("#bomPackage")
            pack = json.loads(pathlib.Path(got.value.path()).read_text()); scopes = pack["bomIntake"]["scopes"]
            self.assertEqual([(s["pn"], s["revision"], s["changed"], s["removed"], s["sourceSha256"] == pack["sources"][0]["sha256"]) for s in scopes], [("85001-002", "-N", 1, 1, True)])
            self.assertEqual(pg.evaluate("window.__readPart('85001-002 -N')"), original, "exporting writes nothing")
            pg.wait_for_function("!document.getElementById('bomApply').disabled")
            pg.click("#bomApply"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('confirmed line change(s)')")
            note = pg.evaluate("window.__readPart('85001-002 -N')"); block = note.split("```sysml")[1].split("```")[0]
            self.assertRegex(block, r"part connectorHousing[^\n]*\[3\]"); self.assertNotIn("09999", block)
            self.assertIn("previous member:", note); self.assertIn("file confirmed complete for 85001-002 | -N", note); self.assertNotIn("> - LINE_", note)
            rec = pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('_ops')).getDirectoryHandle('ImportReceipts'); const o = []; for await (const [n, h] of d.entries()) if (n.startsWith('IMP-')) o.push(JSON.parse(await (await h.getFile()).text())); return o; })()")
            self.assertEqual(sum(e["action"] == "replaced" for r in rec for e in r["entries"]), 2)
            pg.wait_for_selector("#checkOut >> text=Complete")
            pg.wait_for_function("!document.querySelector('main').inert"); scan(); self.assertIn("0 change(s) proposed", pg.inner_text("#bomUpdOut"))
            self.assertFalse(pg.is_visible("#bomConfirmPanel"))
            b.close()
        self.assertEqual(errors, [])


if __name__ == "__main__":
    unittest.main()
