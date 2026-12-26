import re
"""Drive the single-file HTML importer in a real Chromium: no network, QEAX analysis, vault check."""
import pathlib, shutil, sqlite3, tempfile, unittest, zipfile, io

try:
    from playwright.sync_api import sync_playwright
except Exception:  # pragma: no cover
    sync_playwright = None

ROOT = pathlib.Path(__file__).resolve().parents[2]
HTML = ROOT / "tools/importer/dist/mdse_importer.html"
FIX = ROOT / "testing/fixtures/golden-charger"


def make_qeax(path, objects=700, connectors=1234, diagrams=57):
    db = sqlite3.connect(path)
    db.execute("PRAGMA page_size=1024")
    db.execute("CREATE TABLE t_object(Object_ID INTEGER PRIMARY KEY, ea_guid TEXT, Name TEXT, Object_Type TEXT)")
    db.execute("CREATE TABLE t_connector(Connector_ID INTEGER PRIMARY KEY, Connector_Type TEXT, Start_Object_ID INT, End_Object_ID INT)")
    db.execute("CREATE TABLE t_package(Package_ID INTEGER PRIMARY KEY, Name TEXT)")
    db.execute("CREATE TABLE t_diagram(Diagram_ID INTEGER PRIMARY KEY, Name TEXT)")
    db.executemany("INSERT INTO t_object VALUES (?,?,?,?)", [(i, "{G%d}" % i, "n%d" % i, "Class") for i in range(1, objects + 1)])
    db.executemany("INSERT INTO t_connector VALUES (?,?,?,?)", [(i, "Association", 1, 2) for i in range(1, connectors + 1)])
    db.executemany("INSERT INTO t_package VALUES (?,?)", [(i, "p") for i in range(1, 6)])
    db.executemany("INSERT INTO t_diagram VALUES (?,?)", [(i, "d") for i in range(1, diagrams + 1)])
    db.commit(); db.close()


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class ImporterBrowser(unittest.TestCase):
    def test_page_works_offline_and_reports_source_and_vault(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            make_qeax(d / "m.qeax")
            (d / "x.eapx").write_bytes(b"Standard Jet DB" + bytes(4000))
            vault = d / "vault"; (vault / "10_Model").mkdir(parents=True)
            for n in ("Charger.md", "Controller.md"):
                shutil.copy(FIX / n, vault / "10_Model" / n)
            bad = (FIX / "Power Module.md").read_text().replace("id: OBJ-", "id: ACT-")
            (vault / "10_Model" / "Broken.md").write_text(bad)
            (vault / "README.md").write_text("# no frontmatter\n")
            requests, errors = [], []
            with sync_playwright() as pw:
                b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
                pg = b.new_page()
                pg.on("request", lambda r: requests.append(r.url))
                pg.on("pageerror", lambda e: errors.append(str(e)))
                pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
                pg.goto(HTML.as_uri())
                self.assertIn("build ", pg.inner_text("#build"))
                # the page asks for a name first and cannot be used until one is given
                self.assertTrue(pg.is_visible("#whoDlg"))
                pg.keyboard.press("Escape"); self.assertTrue(pg.is_visible("#whoDlg"), "cannot be dismissed without a name")
                pg.fill("#whoName", "Spencer"); pg.click("#whoSave"); self.assertIn("first and a last", pg.inner_text("#whoErr"))
                pg.fill("#whoName", "Spencer Skelly"); self.assertEqual(pg.inner_text("#whoCode"), "skellyspencer"); pg.click("#whoSave")
                self.assertFalse(pg.is_visible("#whoDlg")); self.assertIn("skellyspencer", pg.inner_text("#who"))
                # a pressed button is acknowledged: a note names it and the button dips (D-0093)
                self.assertIn("Save and continue", pg.inner_text("#pressToast"))
                pg.wait_for_function("document.getElementById('pressToast').classList.contains('on')")

                pg.wait_for_function("!document.querySelector('main').inert")
                pg.set_input_files("#qeax", str(d / "x.eapx"))
                pg.wait_for_function("document.getElementById('srcStatus').textContent.includes('SQLite')")
                self.assertIn("not a SQLite database", pg.inner_text("#srcStatus"))

                pg.wait_for_function("!document.querySelector('main').inert")
                pg.set_input_files("#qeax", str(d / "m.qeax"))
                pg.wait_for_function("document.getElementById('srcOut').textContent.includes('t_object')")
                rows = {r.split("\t")[0]: r for r in pg.inner_text("#srcOut").split("\n") if r.startswith("t_")}
                self.assertRegex(rows["t_object"], r"\b700\b"); self.assertRegex(rows["t_connector"], r"\b1234\b")
                self.assertNotIn("t_diagram", pg.inner_text("#srcOut"))  # diagrams are never read
                self.assertIn("out of scope", pg.inner_text("#srcOut"))
                self.assertIn("m.qeax", pg.inner_text("#srcStatus"))

                pg.wait_for_function("!document.querySelector('main').inert")
                pg.set_input_files("#scanInput", str(vault))
                pg.wait_for_function("document.getElementById('vaultOut').textContent.includes('Markdown files')")
                out = pg.inner_text("#vaultOut")
                self.assertIn("3 governed notes", out)
                self.assertIn("1 with issues", out)
                self.assertIn("Broken.md", out); self.assertIn("ID_PREFIX", out)
                self.assertNotIn("Charger.md\t", out)
                self.assertTrue(pg.is_disabled("#genNew"), "folder inventory is not ZIP mode")
                self.assertTrue(pg.is_disabled("#genAdd"), "folder inventory grants no write permission")
                pg.click("#clearVault")
                pg.wait_for_function("!document.querySelector('main').inert && !document.getElementById('genNew').disabled")
                self.assertTrue(pg.is_disabled("#genAdd"), "ZIP mode grants no live write permission")
                b.close()
            self.assertEqual(errors, [])
            self.assertEqual([r for r in requests if not r.startswith("file:")], [], "the page must make no network requests")


SEED = r"""
async () => {
  const root = await navigator.storage.getDirectory();
  for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });
  const put = async (path, text) => { let d = root; const ps = path.split('/'); for (const p of ps.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true }); const w = await (await d.getFileHandle(ps.at(-1), { create: true })).createWritable(); await w.write(text); await w.close(); };
  await put('.vault.yaml', 'vault_uid: 20250101000000000\nvault_name: Acme\nauthor: pat\nmdse_release: 0.0.0-old\nschema: mdse-vault/0.1\n');
  await put('.obsidian/app.json', '{"vimMode": true}');
  await put('.obsidian/community-plugins.json', '["templater-obsidian"]');
  await put('99_System/05_Templates/Template - Requirement.md', 'stale template\n');
  await put('README.md', '# my readme\n');
  await put('10_Model/Charger.md', 'my note\n');
  window.showDirectoryPicker = async () => root;
  window.__write = put;
  window.confirm = () => true;
  window.__readPart = async (pn) => { const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') { const r = await walk(h, pre + n + '/'); if (r) return r; } else if (n === pn + '.md' && pre.startsWith('BOM/Parts/')) return await (await h.getFile()).text(); } return null; }; return await walk(root, ''); };
  window.__read = async (path) => { try { let d = root; const ps = path.split('/'); for (const p of ps.slice(0, -1)) d = await d.getDirectoryHandle(p); return await (await (await d.getFileHandle(ps.at(-1))).getFile()).text(); } catch (_) { return null; } };
}
"""


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class VaultUpdateBrowser(unittest.TestCase):
    def test_update_vault_configuration_without_a_source(self):
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            # a file:// page has an opaque origin and no storage, so serve the same bytes from an https origin (nothing leaves the machine)
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            self.assertTrue(pg.is_disabled("#updPreview"), "needs a folder")
            pg.evaluate(SEED)
            pg.click("#pick")
            pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            self.assertFalse(pg.is_disabled("#updPreview"))
            self.assertTrue(pg.is_disabled("#genAdd"), "no source chosen, so no import")
            pg.click("#taskMaintenance")
            pg.click("#updPreview")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Ready')")
            out = pg.inner_text("#updOut")
            self.assertIn("Template - Requirement.md", out); self.assertIn("replace", out)
            self.assertIn("mdse-workbench/main.js", out)
            self.assertIn("README.md", out); self.assertIn("not overwritten", out)
            self.assertIsNone(pg.evaluate("window.__read('.obsidian/plugins/mdse-workbench/main.js')"), "preview writes nothing")
            pg.click("#updApply")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Updated')")
            self.assertIn("MDSE Workbench", pg.evaluate("window.__read('.obsidian/plugins/mdse-workbench/main.js')"))
            self.assertIn("mdse-workbench", pg.evaluate("window.__read('.obsidian/community-plugins.json')"))
            self.assertIn("templater-obsidian", pg.evaluate("window.__read('.obsidian/community-plugins.json')"))
            self.assertIn("vimMode", pg.evaluate("window.__read('.obsidian/app.json')"))
            self.assertNotEqual(pg.evaluate("window.__read('99_System/05_Templates/Template - Requirement.md')"), "stale template\n")
            self.assertEqual(pg.evaluate("window.__read('README.md')"), "# my readme\n")
            self.assertEqual(pg.evaluate("window.__read('10_Model/Charger.md')"), "my note\n")
            self.assertIn("vault_uid: 20250101000000000", pg.evaluate("window.__read('.vault.yaml')"))
            # a second preview finds nothing left to do
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.click("#taskMaintenance")
            pg.click("#updPreview")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('already current')")
            self.assertTrue(pg.is_disabled("#updApply"))
            b.close()
        self.assertEqual(errors, [])


    def test_nonempty_nonvault_folder_cannot_be_initialized_by_maintenance_update(self):
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(accept_downloads=True)
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.evaluate("""async () => {
              const root = await navigator.storage.getDirectory();
              await root.removeEntry('.vault.yaml'); await root.removeEntry('.obsidian', {recursive: true});
            }""")
            pg.click("#pick")
            pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('empty / uninitialized folder')")
            pg.wait_for_function("!document.querySelector('main').inert")
            self.assertTrue(pg.is_disabled("#taskMaintenance"), "unrelated folder cannot enter maintenance")
            self.assertFalse(pg.is_visible("#updPreview"))
            with tempfile.TemporaryDirectory() as srcdir:
                src = pathlib.Path(srcdir) / "bom.tsv"; src.write_text(BOM_TSV)
                pg.wait_for_function("!document.querySelector('main').inert")
                pg.set_input_files("#bomFile", str(src))
                pg.wait_for_function("!document.querySelector('main').inert && document.getElementById('bomStatus').textContent.includes('bom.tsv')")
                self.assertTrue(pg.is_disabled("#genAdd"), "nonempty folder without a vault marker cannot be initialized")
            self.assertIsNone(pg.evaluate("window.__read('.vault.yaml')"))
            self.assertEqual(pg.evaluate("window.__read('10_Model/Charger.md')"), "my note\n")
            b.close()
        self.assertEqual(errors, [])

    def test_preview_rejects_external_edit_or_new_occupied_backup_without_writes(self):
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick")
            pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.click("#taskMaintenance")
            pg.click("#updPreview")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Ready')")
            pg.evaluate("async () => { await window.__write('.obsidian/app.json', '{\"vimMode\": false, \"changedInObsidian\": true}'); }")
            pg.click("#updApply")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Vault changed since Preview')")
            self.assertIn("changedInObsidian", pg.evaluate("window.__read('.obsidian/app.json')"))
            self.assertEqual(pg.evaluate("window.__read('99_System/05_Templates/Template - Requirement.md')"), "stale template\n")
            self.assertIsNone(pg.evaluate("window.__read('.obsidian/plugins/mdse-workbench/main.js')"))
            self.assertEqual(pg.evaluate("window.__read('10_Model/Charger.md')"), "my note\n")
            self.assertTrue(pg.is_disabled("#updApply"))
            self.assertTrue(pg.evaluate("() => badPaths([{path:'Docs/CON.md'}, {path:'Docs/trailing. '}, {path:'Docs/a.md'}, {path:'Docs/A.md'}]).length >= 3"))
            self.assertTrue(pg.evaluate("() => badPaths([{path:'Docs/Café.md'}, {path:'Docs/Cafe\\u0301.md'}]).length > 0"),
                            "macOS Unicode-normalizing paths must not collide")
            b.close()
        self.assertEqual(errors, [])

    def test_failed_mid_update_holds_targets_and_retains_verified_backups(self):
        errors = []
        with sync_playwright() as pw:
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick")
            pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.click("#taskMaintenance")
            pg.click("#updPreview")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Ready')")
            pg.evaluate("""() => {
              const original = writeFile; let failed = false;
              writeFile = async (root, path, data) => {
                if (!failed && path === '.obsidian/community-plugins.json') {
                  failed = true; throw Error('Simulated interrupted write');
                }
                return original(root, path, data);
              };
            }""")
            pg.click("#updApply")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Update stopped')")
            status = pg.inner_text("#updStatus")
            self.assertIn("Simulated interrupted write", status)
            self.assertIn("No automatic rollback", status)
            self.assertIn("vimMode", pg.evaluate("window.__read('.obsidian/app.json')"))
            self.assertIn("newLinkFormat", pg.evaluate("window.__read('.obsidian/app.json')"))
            self.assertEqual(pg.evaluate("window.__read('.obsidian/community-plugins.json')"), '["templater-obsidian"]')
            self.assertIsNotNone(pg.evaluate("window.__read('.gitignore')"), "new config files remain for review")
            self.assertTrue(pg.evaluate("""async () => {
              const root = await navigator.storage.getDirectory();
              const d = await (await root.getDirectoryHandle('.mdse')).getDirectoryHandle('deployment-journal');
              const names=[]; for await(const [n] of d.entries()) names.push(n);
              if(names.length!==1 || !names[0].endsWith('.intent.json')) return false;
              const p=JSON.parse(await (await (await d.getFileHandle(names[0])).getFile()).text());
              return p.operations.some(w=>w.path==='.obsidian/app.json' && w.before==='{"vimMode": true}' && w.after.includes('newLinkFormat'));
            }"""))
            pg.click("#taskMaintenance")
            pg.click("#updPreview")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Ready')")
            pg.click("#updApply")
            pg.wait_for_function("document.getElementById('updStatus').textContent.includes('Unresolved deployment evidence')")
            self.assertEqual(pg.evaluate("window.__read('10_Model/Charger.md')"), "my note\n")
            self.assertEqual(pg.evaluate("window.__read('99_System/05_Templates/Template - Requirement.md')"), "stale template\n")
            self.assertTrue(pg.evaluate("""async () => {
              const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('99_System');
              const imp = await d.getDirectoryHandle('11_Import');
              for await (const [name] of imp.entries()) if (name.startsWith('Update ')) return true;
              return false;
            }"""), "recoverable backups must remain after rollback")
            b.close()
        self.assertEqual(errors, [])


# D-0172: the children carry a lettered CL1, because CL1 -0 is not a revision and makes no note (BOM-073)
BOM_TSV = "\n".join(["Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2",
    "85001-002\t-N\t99\tCABLE ASSY\tbuy\tPRODUCTIONPREPARATION\t1\t85003\tA\t01\tCONNECTOR HOUSING\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t2\tea\t85001-002-N99",
    "85001-002\t-N\t99\tCABLE ASSY\tbuy\tPRODUCTIONPREPARATION\t4\t85008-006-M\tA\t01\tWIRE 22AWG\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t0.559\tM\t85001-002-N99"]) + "\n"


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class FullVaultBuild(unittest.TestCase):
    def test_bom_only_build_gives_a_full_bootstrap_vault_zip(self):
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            f = pathlib.Path(d) / "bom.tsv"; f.write_text(BOM_TSV)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(accept_downloads=True)
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.goto(HTML.as_uri())
            self.assertTrue(pg.is_disabled("#genNew"))
            pg.fill("#whoName", "Spencer Skelly"); pg.click("#whoSave")
            self.assertFalse(pg.is_disabled("#genNew"), "registered author can build the empty base vault without source")
            self.assertEqual(pg.inner_text("#genNew"), "Build empty base vault (ZIP)")
            self.assertTrue(pg.is_disabled("#genCheck"), "no source means no translation check")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(f))
            pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom.tsv')")
            self.assertIn("flat", pg.inner_text("#bomOut"))
            self.assertFalse(pg.is_disabled("#genNew"))
            pg.fill("#vname", "Acme Vault")
            with pg.expect_download() as dl:
                pg.click("#genNew")
            z = zipfile.ZipFile(dl.value.path()); names = set(z.namelist())
            self.assertIn("flat", pg.inner_text("#genOut"))
            self.assertEqual(pg.get_attribute("#pbar", "aria-valuenow"), "100")
            for plug in ("mdse-bootstrap", "mdse-workbench", "mdse-testbench", "templater-obsidian", "advanced-canvas", "obsidian-git"):
                for fn in ("main.js", "manifest.json"):
                    self.assertIn(".obsidian/plugins/%s/%s" % (plug, fn), names)
            y = z.read(".vault.yaml").decode()
            self.assertIn("author: skellyspencer", y); self.assertIn("vault_name: Acme Vault", y); self.assertNotIn("UNINITIALIZED", y)
            self.assertIn("99_System/04_People/Spencer Skelly.md", names)
            self.assertIn("skellyspencer", z.read("99_System/04_People/Spencer Skelly.md").decode())
            self.assertIn("mdse-bootstrap", z.read(".obsidian/community-plugins.json").decode())
            self.assertIn("99_System/05_Templates", z.read(".obsidian/plugins/templater-obsidian/data.json").decode())
            parts = [n for n in names if n.startswith("BOM/Parts/") and not n.endswith("/")]   # the ZIP also carries explicit directory entries
            self.assertEqual(len(parts), 6, "3 part numbers and a note for each CL1 (D-0135)")
            self.assertTrue(any(n.startswith("99_System/11_Import/BOM Findings") for n in names))
            self.assertIn("Trust author and enable plugins", pg.inner_text("#trustBody"))
            b.close()
        self.assertEqual(errors, [])


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class InterruptedExistingImportBrowser(unittest.TestCase):
    def test_import_rollback_removes_new_parts_and_preserves_existing_note(self):
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            src = pathlib.Path(d) / "bom.tsv"; src.write_text(BOM_TSV)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(accept_downloads=True)
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick")
            pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(src))
            pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom.tsv')")
            pg.uncheck("#toolUpd")
            pg.evaluate("""() => {
              // pipeline writes go through the guarded write (compare, write, retry only if unchanged)
              const original = guardedWrite; let n = 0; window.__originalGuardedWrite = original;
              guardedWrite = async (path, data, expected) => {
                if (path.startsWith('BOM/Parts/') && ++n === 2) throw Error('Injected BOM import interruption');
                return original(path, data, expected);
              };
            }""")
            pg.click("#genAdd")
            # D-0200: one failed file pauses the run; the rest is written, the user's note is untouched, Resume finishes it
            pg.wait_for_function("document.getElementById('genStatus').textContent.includes('could not be written')")
            self.assertIn("Injected BOM import interruption", pg.inner_text("#genStatus"))
            self.assertEqual(pg.evaluate("window.__read('10_Model/Charger.md')"), "my note\n")
            self.assertIn("Unfinished IMP-", pg.inner_text("#workOut"))
            self.assertFalse(pg.evaluate("(async () => { try { const r = await navigator.storage.getDirectory(); await (await r.getDirectoryHandle('_ops')).getDirectoryHandle('ImportReceipts'); return true; } catch (e) { return false; } })()"),
                             "no import record until the run is finished")
            pg.evaluate("() => { guardedWrite = window.__originalGuardedWrite; }")
            pg.click("#workOut >> text=Resume")
            pg.wait_for_function("document.getElementById('workMsg').textContent.includes('wrote')")
            self.assertIsNotNone(pg.evaluate("window.__readPart('85001-002')"), "the paused part is written by Resume")
            self.assertNotIn("Unfinished", pg.inner_text("#workOut"))
            self.assertIn("Import record:", pg.inner_text("#workMsg"))
            b.close()
        self.assertEqual(errors, [])


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class BomUpdateBrowser(unittest.TestCase):
    def test_second_bom_is_scanned_and_only_ticked_changes_are_written(self):
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            v1 = pathlib.Path(d) / "bom1.tsv"; v1.write_text(BOM_TSV)
            v2 = pathlib.Path(d) / "bom2.tsv"; v2.write_text(BOM_TSV.replace("\t2\tea\t", "\t3\tea\t").replace("CABLE ASSY\t", "CABLE ASSEMBLY\t"))
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            self.assertTrue(pg.is_disabled("#bomScan"), "needs a BOM")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(v1)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom1.tsv')")
            pg.uncheck("#toolUpd"); pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Wrote')")
            note = pg.evaluate("window.__readPart('85001-002')")
            self.assertIn("importHash:", note); self.assertIn("importSource: bom1.tsv", note)
            # D-0175: the import check runs after the write and finds every record in the vault
            pg.wait_for_selector("#checkOut >> text=Complete")
            self.assertIn("Written by this run", pg.inner_text("#checkOut"))
            names0 = pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('99_System')).getDirectoryHandle('11_Import'); const o = []; for await (const [n] of d.entries()) o.push(n); return o; })()")
            self.assertTrue(any(n.startswith("Import Check ") for n in names0), names0)
            # the same file again: nothing to change
            pg.click("#bomScan"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Nothing has been written')")
            self.assertIn("0 change(s) proposed", pg.inner_text("#bomUpdOut"))
            # the changed file: a description and a quantity
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(v2)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom2.tsv')")
            pg.click("#bomScan"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Nothing has been written')")
            out = pg.inner_text("#bomUpdOut")
            self.assertIn("Part description changed", out); self.assertIn("Assembly line changed", out)
            # Scope review is a private, read-only evidence export, not authorization.
            import json
            original = pg.evaluate("window.__readPart('85001-002 -N')")
            self.assertTrue(pg.is_visible("#bomScopePanel"))
            self.assertEqual(pg.input_value("#bomScopeClaim"), "partial")
            self.assertIn("85001-002 | -N", pg.inner_text("#bomScopeTarget"))
            pg.fill("#bomScopeConfirm", "85001-002 | -N")
            pg.fill("#bomScopeReason", "Synthetic partial input")
            with pg.expect_download() as exported:
                pg.click("#bomScopeExport")
            report = json.loads(pathlib.Path(exported.value.path()).read_text())
            self.assertEqual(report["assessment"], "partial")
            self.assertFalse(report["authorizesWrite"])
            self.assertFalse(report["authenticatedApproval"])
            self.assertEqual(report["target"]["revision"], "-N")
            self.assertTrue(report["existingMembers"] and report["sourceRows"])
            previews = [p for p in report["memberPreviews"] if p["status"] == "preview"]
            self.assertEqual(len(previews), 1)
            self.assertEqual((previews[0]["oldValue"], previews[0]["newValue"]), ("2", "3"))
            self.assertFalse(previews[0]["authorizesWrite"])
            self.assertEqual(pg.evaluate("window.__readPart('85001-002 -N')"), original)
            self.assertEqual(pg.input_value("tbody[data-cat=LINE_CHANGED] select.decision"), "review")
            # D-0199: changes are never applied at import; they are flagged on the note and recorded for review
            self.assertEqual(pg.input_value("tbody[data-cat=DESCRIPTION] select.decision"), "review")
            pg.click("button.bomBulk[data-cat=DESCRIPTION][data-decision=approve]")
            self.assertEqual(pg.input_value("tbody[data-cat=DESCRIPTION] select.decision"), "review", "a change cannot be approved at import")
            self.assertFalse(pg.is_disabled("#bomApply")); self.assertRegex(pg.inner_text("#bomApply"), r"flag \d+ for review")
            pg.click("#bomApply"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Applied')")
            note = pg.evaluate("window.__readPart('85001-002 -N')")
            self.assertNotIn("description: CABLE ASSEMBLY", note, "the description is not overwritten")
            self.assertRegex(note, r"> \[!flagConflict\] Import IMP-\d{6}-\d{6}-[a-z-]+: \d+ value\(s\) to review")
            self.assertIn("CABLE ASSEMBLY", note, "the imported value is listed on the note for review")
            self.assertRegex(note, r"part connectorHousing[^\n]*\[2\]", "the existing quantity survives an ordinary import")
            self.assertIn("LINE_CHANGED usage:1", note, "the quantity is explicitly flagged for review")
            self.assertNotIn("Structure replaced by the latest BOM import", note)
            rec = pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('_ops')).getDirectoryHandle('ImportReceipts'); const o = []; for await (const [n, h] of d.entries()) if (n.startsWith('IMP-')) o.push(JSON.parse(await (await h.getFile()).text())); return o; })()")
            self.assertTrue(any(any(e["action"] == "review" and e["imported"] and "CABLE ASSEMBLY" in e["imported"] for e in r["entries"]) for r in rec), rec)
            names = pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('99_System')).getDirectoryHandle('11_Import'); const o = []; for await (const [n] of d.entries()) o.push(n); return o; })()")
            self.assertTrue(any(n.startswith("BOM Update ") for n in names), names)
            # D-0199/D-0202: the differences are listed on the notes for review, so the check after Apply is complete
            pg.wait_for_selector("#checkOut >> text=Complete")
            self.assertIn("Flagged on the note for review", pg.inner_text("#checkOut"))
            self.assertEqual(pg.inner_text("#workOut").strip(), "", "a complete check removes the run's work-folder copies")
            # the standalone check writes nothing and gives the same answer
            before = len(pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('99_System')).getDirectoryHandle('11_Import'); const o = []; for await (const [n] of d.entries()) o.push(n); return o; })()"))
            pg.evaluate("document.getElementById('checkOut').innerHTML = ''")
            pg.click("#checkNow"); pg.wait_for_selector("#checkOut >> text=Download the report")
            self.assertIn("Complete", pg.inner_text("#checkOut")); self.assertNotIn("Not complete", pg.inner_text("#checkOut"))
            after = pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('99_System')).getDirectoryHandle('11_Import'); const o = []; for await (const [n] of d.entries()) o.push(n); return o; })()")
            self.assertEqual(len(after), before, "Check import writes nothing")
            # differences stay offered for review; applying again adds no second flag for the same item (IMP-076)
            pg.click("#bomScan"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Nothing has been written')")
            out = pg.inner_text("#bomUpdOut"); self.assertIn("Assembly line changed", out, "the existing line remains pending review"); self.assertIn("Part description changed", out)
            before_flag = pg.evaluate("window.__readPart('85001-002 -N')")
            pg.wait_for_timeout(1100)  # import ids are per second
            pg.click("#bomApply"); pg.wait_for_function("/Applied|Scan again/.test(document.getElementById('bomUpdStatus').textContent)")
            self.assertIn("Applied", pg.inner_text("#bomUpdStatus"))
            self.assertEqual(pg.evaluate("window.__readPart('85001-002 -N')").count("[!flagConflict] Import"), before_flag.count("[!flagConflict] Import"))
            b.close()

    def _scanned_update(self, pw, d, errors):
        """A vault from bom1, then bom2 scanned with every change ticked. Returns (browser, page)."""
        v1 = pathlib.Path(d) / "bom1.tsv"; v1.write_text(BOM_TSV)
        v2 = pathlib.Path(d) / "bom2.tsv"; v2.write_text(BOM_TSV.replace("\t2\tea\t", "\t3\tea\t").replace("CABLE ASSY\t", "CABLE ASSEMBLY\t"))
        b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
        pg = b.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
        pg.goto("https://mdse.test/importer.html")
        pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
        pg.evaluate(SEED)
        pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
        pg.wait_for_function("!document.querySelector('main').inert")
        pg.set_input_files("#bomFile", str(v1)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom1.tsv')")
        pg.uncheck("#toolUpd"); pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Wrote')")
        pg.wait_for_function("!document.querySelector('main').inert")
        pg.set_input_files("#bomFile", str(v2)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom2.tsv')")
        pg.click("#bomScan"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Nothing has been written')")
        for k in pg.query_selector_all("button.bomBulk[data-kind][data-decision=approve]"):
            k.click()
        self.assertFalse(pg.is_disabled("#bomApply"))
        pg.evaluate("""() => { window.__partPath = async (pn) => { const root = await navigator.storage.getDirectory(); const walk = async (d, pre) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') { const r = await walk(h, pre + n + '/'); if (r) return r; } else if (n === pn + '.md' && pre.startsWith('BOM/Parts/')) return pre + n; } return null; }; return await walk(root, ''); }; }""")
        return b, pg

    def test_bom_apply_keeps_a_note_edited_after_the_scan_and_writes_the_rest(self):
        """D-0200: a note changed since the scan is not overwritten; it is re-planned by a new scan; the rest is written."""
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            b, pg = self._scanned_update(pw, d, errors)
            path = pg.evaluate("window.__partPath('85001-002 -N')")
            self.assertIsNotNone(path)
            edited = pg.evaluate("window.__read(%r)" % path) + "\nEdited by hand after the scan.\n"
            pg.evaluate("([p, t]) => window.__write(p, t)", [path, edited])
            pg.click("#bomApply")
            pg.wait_for_selector("#bomRescanned")   # review item 11: scanned again automatically
            self.assertEqual(pg.evaluate("window.__read(%r)" % path), edited, "the edit made after the scan is kept")
            self.assertIn("changed since the scan were not overwritten", pg.inner_text("#bomUpdOut"))
            self.assertIn("change(s) proposed", pg.inner_text("#bomUpdOut"), "the new scan's proposals are shown")
            self.assertFalse(pg.is_disabled("#bomApply") and pg.evaluate("bomScanned === null"), "the new scan can be applied")
            b.close()
        self.assertEqual(errors, [])

    def test_bom_apply_pauses_when_a_write_fails_and_resume_finishes(self):
        """D-0200: a failure pauses the run without rolling back verified writes; Resume writes the rest and the record last."""
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            b, pg = self._scanned_update(pw, d, errors)
            pg.evaluate("""() => {
              window.__originalGuardedWrite = guardedWrite; let n = 0;
              guardedWrite = async (p, data, expected) => {
                if (p.startsWith('BOM/') && ++n === 1) throw Error('Injected BOM update interruption');
                return window.__originalGuardedWrite(p, data, expected);
              };
            }""")
            pg.click("#bomApply")
            pg.wait_for_function("document.getElementById('bomUpdOut').textContent.includes('could not be written')")
            self.assertIn("Injected BOM update interruption", pg.inner_text("#bomUpdOut"))
            self.assertIn("Unfinished IMP-", pg.inner_text("#workOut"))
            pg.evaluate("() => { guardedWrite = window.__originalGuardedWrite; }")
            pg.click("#workOut >> text=Resume")
            pg.wait_for_function("document.getElementById('workMsg').textContent.includes('wrote')")
            self.assertIn("Import record:", pg.inner_text("#workMsg"))
            self.assertNotIn("Unfinished", pg.inner_text("#workOut"))
            b.close()
        self.assertEqual(errors, [])

    def test_second_bom_into_a_folder_the_page_filled_sees_a_vault_and_never_replaces_notes(self):
        # D-0069: the folder was empty when picked; after the first write it is a vault, and the second run must read it
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            v1 = pathlib.Path(d) / "bom1.tsv"; v1.write_text(BOM_TSV)
            v2 = pathlib.Path(d) / "bom2.tsv"; v2.write_text(BOM_TSV.replace("\t2\tea\t", "\t3\tea\t"))
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED.replace("await put('.vault.yaml'", "if (false) await put('.vault.yaml'").replace("await put('.obsidian/app.json'", "if (false) await put('.obsidian/app.json'").replace("await put('.obsidian/community-plugins.json'", "if (false) await put('.obsidian/community-plugins.json'").replace("await put('99_System/05_Templates", "if (false) await put('99_System/05_Templates").replace("await put('README.md'", "if (false) await put('README.md'").replace("await put('10_Model/Charger.md'", "if (false) await put('10_Model/Charger.md'"))
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('empty / uninitialized folder')")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.select_option("#collab", "git")   # D-0196: this test is about BOMs, not the SharePoint work folder
            pg.set_input_files("#bomFile", str(v1)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom1.tsv')")
            pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Wrote')")
            first = pg.evaluate("window.__readPart('85001-002')"); vy = pg.evaluate("window.__read('.vault.yaml')")
            self.assertRegex(vy, r"(?m)^collaboration: git$", "a new vault records its collaboration mode")
            pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")   # the page reads the folder again after writing
            selected_uid = pg.evaluate("selectedVaultUid")
            self.assertTrue(selected_uid, "initialized vault has a stable UID")
            # the same folder, no new pick: a second BOM
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(v2)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom2.tsv')")
            pg.click("#genAdd"); pg.wait_for_function("/Wrote|Nothing to change|nothing written/.test(document.getElementById('genStatus').textContent)")
            self.assertEqual(pg.evaluate("window.__readPart('85001-002')"), first, "an existing part is not replaced")
            self.assertEqual(pg.evaluate("window.__read('.vault.yaml')"), vy, "the vault identity is not rewritten")
            self.assertEqual(pg.evaluate("selectedVaultUid"), selected_uid, "same vault context persists through both imports")
            self.assertFalse(pg.is_disabled("#bomScan"), "the update scan is available")
            # a write that would put a different note on an existing path, or reuse an id, is refused
            clash = pg.evaluate("""() => { const t = (id, uid) => `---\nid: ${id}\nuid: ${uid}\n---\n`; const [pp, old] = vaultFiles.find(([p]) => p.endsWith('/85001-002.md')); const id = /^id: (\\S+)$/m.exec(old)[1]; const uid = /^uid: (\\S+)$/m.exec(old)[1];
              return [writeClashes([{ path: pp, content: old }]), writeClashes([{ path: pp, content: t(id, 'other') }]), writeClashes([{ path: 'BOM/Parts/ZZ.md', content: t(id, 'u2') }]), (vaultFiles.push(['99_System/02_AI/EX.md', '# x\\n```\\nid: REQ-00042\\nuid: 1\\n```\\n']), writeClashes([{ path: 'REQ/REQ-00042.md', content: t('REQ-00042', 'u3') }]))]; }""")
            self.assertEqual(clash[0], []); self.assertIn("different note", clash[1][0]); self.assertIn("already belongs", clash[2][0]); self.assertEqual(clash[3], [], "an id in an example in the text is not a note's id (D-0077)")
            b.close()
        self.assertEqual(errors, [])

    def test_additions_arrive_ticked_and_changes_do_not(self):
        """D-0057: a later BOM that adds a line is ticked for the user; a quantity change in the same file is not."""
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            v1 = pathlib.Path(d) / "bom1.tsv"; v1.write_text(BOM_TSV)
            extra = "85001-002\t-N\t99\tCABLE ASSY\tbuy\tPRODUCTIONPREPARATION\t5\t09999\tA\t01\tNEW GROMMET\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t1\tea\t85001-002-N99\n"
            v2 = pathlib.Path(d) / "bom2.tsv"; v2.write_text(BOM_TSV.replace("\t2\tea\t", "\t3\tea\t") + extra)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(v1)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom1.tsv')")
            pg.uncheck("#toolUpd"); pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Wrote')")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(v2)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom2.tsv')")
            pg.click("#bomScan"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Nothing has been written')")
            self.assertIn("Additions are proposed by default; none have been applied.", pg.inner_text("#bomUpdStatus"))
            self.assertNotIn("09999", pg.evaluate("window.__readPart('85001-002 -N')"), "preview cannot modify existing BOM")
            def decision(cat):
                return pg.input_value("tbody[data-cat=" + cat + "] select.decision")
            def bulk(kind, value):
                pg.click("button.bomBulk[data-kind=" + kind + "][data-decision=" + value + "]")
            self.assertEqual(decision("NEW_PART"), "approve")
            self.assertEqual(decision("NEW_REVISION"), "approve")
            self.assertEqual(decision("LINE_ADDED"), "approve")
            self.assertEqual(decision("LINE_CHANGED"), "review", "existing structure requires review")
            self.assertFalse(pg.is_disabled("#bomApply")); self.assertIn("Legacy local apply: 3 addition(s)", pg.inner_text("#bomApply"))
            bulk("change", "deny")
            self.assertEqual(decision("LINE_CHANGED"), "deny"); self.assertIn("record 1 denied", pg.inner_text("#bomApply"))
            bulk("add", "pending")
            self.assertIn("Legacy local apply: 0 addition(s)", pg.inner_text("#bomApply"))
            bulk("change", "approve"); bulk("add", "approve")
            self.assertEqual(decision("LINE_CHANGED"), "review")
            pg.click("button.bomBulk[data-cat=NEW_PART][data-decision=deny]")
            self.assertEqual(decision("NEW_PART"), "deny")
            pg.click("#bomApply")
            pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('required note was denied')")
            self.assertNotIn("09999", pg.evaluate("window.__readPart('85001-002 -N')"))
            pg.click("button.bomBulk[data-cat=NEW_PART][data-decision=approve]")
            pg.click("#bomApply"); pg.wait_for_function("document.getElementById('bomUpdStatus').textContent.includes('Applied')")
            note = pg.evaluate("window.__readPart('85001-002 -N')")
            self.assertIn("09999", note, "the new line was written")
            self.assertRegex(note, r"part connectorHousing[^\n]*\[2\]", "the original quantity remains")
            self.assertIn("LINE_CHANGED", note)
            b.close()
        self.assertEqual(errors, [])


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class ExchangePackageBrowser(unittest.TestCase):
    """D-0209: export a vault as an exchange package, bring it into another vault, and a repeat changes nothing."""
    def test_export_then_bring_in_into_a_fresh_vault(self):
        import json
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            v1 = pathlib.Path(d) / "bom1.tsv"; v1.write_text(BOM_TSV)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(accept_downloads=True)
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(v1)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom1.tsv')")
            pg.uncheck("#toolUpd"); pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Wrote')")
            pg.wait_for_selector("#checkOut >> text=Complete")
            pg.evaluate("window.__write('Docs/spec.pdf', '%PDF-1.4 fake')")
            part = pg.evaluate("window.__readPart('85001-002')")
            # export
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.click("#taskMaintenance")
            with pg.expect_download() as dl:
                pg.click("#xchExport")
            zpath = pathlib.Path(d) / dl.value.suggested_filename; dl.value.save_as(zpath)
            self.assertTrue(zpath.name.endswith(".mdse.zip"), zpath.name)
            self.assertIn("Nothing in the vault was changed", pg.inner_text("#xchStatus"))
            z = zipfile.ZipFile(zpath); names = z.namelist(); m = json.loads(z.read("manifest.json"))
            self.assertEqual((m["format"], m["formatVersion"], m["vaultSchema"]), ("mdse-exchange", 1, "mdse-vault/0.1"))
            self.assertGreater(m["counts"]["notes"], 0); self.assertGreater(m["counts"]["relationships"], 0)
            self.assertIn("files/Docs/spec.pdf", names); self.assertFalse(any(n.startswith("files/.obsidian") for n in names))
            self.assertIn("notes.csv", names); self.assertIn("relationships.csv", names); self.assertIn("CONTRACT.md", names)
            # a fresh vault
            pg.evaluate(SEED)
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.click("#taskMaintenance")
            self.assertTrue(pg.is_disabled("#xchPreview"), "needs a package")
            pg.set_input_files("#xchFile", str(zpath))
            pg.click("#xchPreview"); pg.wait_for_function("document.getElementById('xchStatus').textContent.includes('Ready')")
            counts = pg.inner_text("#xchCounts")
            self.assertRegex(counts, r"^\d+ to add · 2 already present · 0 conflict\(s\) · \d+ skipped")
            self.assertIsNone(pg.evaluate("window.__readPart('85001-002')"), "preview writes nothing")
            pg.click("#xchApply"); pg.wait_for_selector("#xchDone")
            self.assertIn("Import check complete", pg.inner_text("#xchStatus"))
            self.assertEqual(pg.evaluate("window.__readPart('85001-002')"), part, "the note arrives byte for byte")
            self.assertEqual(pg.evaluate("window.__read('Docs/spec.pdf')"), "%PDF-1.4 fake")
            self.assertEqual(pg.evaluate("window.__read('README.md')"), "# my readme\n")
            rec = pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); const d = await (await r.getDirectoryHandle('_ops')).getDirectoryHandle('ImportReceipts'); const o = []; for await (const [n, h] of d.entries()) if (n.startsWith('IMP-')) o.push(JSON.parse(await (await h.getFile()).text())); return o; })()")
            self.assertTrue(any(s["kind"] == "exchange" and s["name"] == zpath.name for r in rec for s in r["sources"]), rec)
            self.assertTrue(any(e["field"] == "bring-in skipped" for r in rec for e in r["entries"]))
            # a repeat changes nothing
            pg.click("#xchPreview"); pg.wait_for_function("document.getElementById('xchStatus').textContent.includes('Nothing to add')")
            self.assertTrue(pg.is_disabled("#xchApply"))
            b.close()
        self.assertEqual(errors, [])


def make_redline_xlsx(path):
    """A small redline workbook, deflate-compressed like Excel writes it: 85013 struck out, 3000011 new, one alternate row."""
    head = ["0", "1", "Structure", "Number", "Name", "CL1", "CL2", "Manufacturer", "Manufacturer Part Number", "Line Number", "Quantity", "Unit"]
    rows = [dict(zip("ABCDEFGHIJKL", head)),
            {"A": "0", "C": "0", "D": "3000010", "E": "BRACKET ASSY", "F": "B", "G": "03"},
            {"B": "1", "C": "1", "D": ("85013", "3000011"), "E": "SUPPORT AW", "F": "A", "G": "02", "H": "CIRCLE AW", "I": "AW 250", "J": "8", "K": "4.318", "L": "Meter"},
            {"H": "EATON B-LINE", "I": "AW250"}]
    sst, xml = [], []
    for r, row in enumerate(rows, 1):
        cells = []
        for col, v in row.items():
            if isinstance(v, tuple):
                sst.append('<si><r><rPr><strike/></rPr><t>%s</t></r><r><rPr/><t>%s</t></r></si>' % v)
            else:
                sst.append("<si><t>%s</t></si>" % v)
            cells.append('<c r="%s%d" t="s"><v>%d</v></c>' % (col, r, len(sst) - 1))
        xml.append('<row r="%d">%s</row>' % (r, "".join(cells)))
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", "<Types/>")
        z.writestr("xl/workbook.xml", '<workbook><sheets><sheet name="Redline" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>')
        z.writestr("xl/sharedStrings.xml", "<sst>" + "".join(sst) + "</sst>"); z.writestr("xl/worksheets/sheet1.xml", "<worksheet><sheetData>" + "".join(xml) + "</sheetData></worksheet>")


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class RedlineXlsxInBrowser(unittest.TestCase):
    def test_browser_reads_a_compressed_redline_workbook(self):
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            f = pathlib.Path(d) / "redline.xlsx"; make_redline_xlsx(f)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page(accept_downloads=True); pg.goto(HTML.as_uri())
            pg.fill("#whoName", "Spencer Skelly"); pg.click("#whoSave")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.set_input_files("#bomFile", str(f))
            pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('redline.xlsx')")
            self.assertIn("redline", pg.inner_text("#bomOut"))
            with pg.expect_download() as dl:
                pg.click("#genNew")
            z = zipfile.ZipFile(dl.value.path())
            top = [z.read(n).decode() for n in z.namelist() if (n.startswith("BOM/Parts/") and re.search(r"/3000010 [^/]+\.md$", n))][0]
            self.assertIn("P_3000011", top); self.assertIn("was 85013 before this release", top); self.assertNotIn("P_85013", top)
            self.assertTrue(any((n.startswith("BOM/Parts/") and n.endswith("/3000011.md")) for n in z.namelist()))
            alt = [z.read(n).decode() for n in z.namelist() if (n.startswith("BOM/Parts/") and re.search(r"/3000011 [^/]+\.md$", n))][0]
            self.assertIn("manufacturer2: EATON B-LINE", alt); self.assertIn("mfgPn2: AW250", alt)
            b.close()


if __name__ == "__main__":
    unittest.main()


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class StagedImportBrowser(unittest.TestCase):
    def test_stage_writes_nothing_then_promote_writes_and_records(self):
        """D-0200 Staged: the import is kept in the local work folder; later plans see it; Promote writes it and its record."""
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            src = pathlib.Path(d) / "bom.tsv"; src.write_text(BOM_TSV)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("!document.querySelector('main').inert")
            # a separate local work folder (browser-private storage stands in for C:\\MDSE_Work)
            pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); await setWorkFolder(await r.getDirectoryHandle('mdse-work-test', {create: true}), false); })()")
            self.assertIn("mdse-work-test", pg.inner_text("#workStatus"))
            pg.set_input_files("#bomFile", str(src)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom.tsv')")
            pg.uncheck("#toolUpd"); pg.check("#stageOnly")
            pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Staged')")
            self.assertIsNone(pg.evaluate("window.__readPart('85001-002')"), "staging writes nothing into the vault")
            self.assertIn("Staged IMP-", pg.inner_text("#workOut"))
            # review item 12: a rescan reuses runs already read from the work folder
            self.assertTrue(pg.evaluate("(async () => { const a = (await stagedRuns())[0]; await rescanVault(); const b = (await stagedRuns())[0]; return !!a && a === b; })()"))
            pg.click("#workOut >> text=Promote")
            pg.wait_for_function("document.getElementById('workMsg').textContent.includes('wrote')")
            self.assertIsNotNone(pg.evaluate("window.__readPart('85001-002')"))
            self.assertIn("Import record:", pg.inner_text("#workMsg"))
            self.assertNotIn("Staged", pg.inner_text("#workOut"))
            b.close()
        self.assertEqual(errors, [])


def seed_in(name, uid):
    """SEED, but the vault is the browser-storage folder `name` (beside the work folder) with its own vault_uid."""
    s = SEED.replace("""  const root = await navigator.storage.getDirectory();
  for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });""",
                     """  const top = await navigator.storage.getDirectory();
  try { await top.removeEntry(%r, { recursive: true }); } catch (e) {}
  const root = await top.getDirectoryHandle(%r, { create: true });""" % (name, name))
    assert s != SEED
    return s.replace("vault_uid: 20250101000000000", "vault_uid: " + uid)


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class WorkFolderPerVaultBrowser(unittest.TestCase):
    def test_runs_belong_to_their_vault_and_staged_runs_promote_in_order(self):
        """Review 2026-12-10 items 3-4: one work folder serves several vaults; staged runs are promoted oldest first."""
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            one = pathlib.Path(d) / "bom.tsv"; one.write_text(BOM_TSV)
            two = pathlib.Path(d) / "bom-other.tsv"; two.write_text(BOM_TSV.replace("85001-002", "85004-009"))
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate("(async () => { const t = await navigator.storage.getDirectory(); for await (const [n] of t.entries()) await t.removeEntry(n, {recursive: true}); })()")
            pg.evaluate(seed_in("vaultA", "20250101000000AAA"))
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("!document.querySelector('main').inert")
            pg.evaluate("(async () => { const t = await navigator.storage.getDirectory(); await setWorkFolder(await t.getDirectoryHandle('work', {create: true}), false); })()")
            pg.uncheck("#toolUpd"); pg.check("#stageOnly")
            for f in (one, two):
                pg.set_input_files("#bomFile", str(f)); pg.wait_for_function("(n) => document.getElementById('bomStatus').textContent.includes(n)", arg=f.name)
                pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('Staged')")
                pg.evaluate("document.getElementById('genStatus').textContent = ''")
                pg.wait_for_timeout(1100)
            pg.wait_for_function("document.querySelectorAll('#workOut p').length === 2")
            buttons = pg.query_selector_all("#workOut button:text('Promote')")
            self.assertEqual([x.is_disabled() for x in buttons], [False, True], "only the oldest staged run can be promoted")
            # another vault with the same work folder sees none of these runs
            pg.evaluate(seed_in("vaultB", "20250101000000BBB"))
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("document.getElementById('workStatus').textContent.includes('work')")
            pg.wait_for_function("!document.querySelector('main').inert")
            self.assertIn("vaultB", pg.inner_text("#vaultStatus"))
            self.assertEqual(pg.inner_text("#workOut").strip(), "")
            # back to the first vault: promote in order
            pg.evaluate("(async () => { const t = await navigator.storage.getDirectory(); const a = await t.getDirectoryHandle('vaultA'); window.showDirectoryPicker = async () => a; })()")
            pg.click("#pick"); pg.wait_for_function("document.querySelectorAll('#workOut p').length === 2")
            for _ in range(2):
                pg.evaluate("document.getElementById('workMsg').textContent = ''")
                pg.click("#workOut button:text('Promote') >> nth=0")
                pg.wait_for_function("document.getElementById('workMsg').textContent.includes('wrote')")
            # D-0202: no import check ran after Promote, so each run's copies are kept, listed as finished, until discarded
            self.assertNotIn("Promote", pg.inner_text("#workOut"))
            self.assertEqual(pg.inner_text("#workOut").count("Finished IMP-"), 2)
            pg.on("dialog", lambda d: d.accept())
            for _ in range(2):
                n = pg.evaluate("document.querySelectorAll('#workOut p').length")
                pg.click("#workOut button:text('Discard copies') >> nth=0"); pg.wait_for_function("(n) => document.querySelectorAll('#workOut p').length === n - 1", arg=n)
            self.assertEqual(pg.inner_text("#workOut").strip(), "")
            self.assertIsNotNone(pg.evaluate("(async () => { const t = await navigator.storage.getDirectory(); window.__vault = await t.getDirectoryHandle('vaultA'); return true; })()"))
            b.close()
        self.assertEqual(errors, [])


@unittest.skipIf(sync_playwright is None or not HTML.exists(), "playwright or built importer unavailable")
class CollaborationModeBrowser(unittest.TestCase):
    def test_existing_sharepoint_vault_retains_legacy_work_folder_guard_and_new_vault_targets_git(self):
        """D-0213: no new SharePoint creation; old pilot mode and recovery protections remain."""
        errors = []
        with tempfile.TemporaryDirectory() as d, sync_playwright() as pw:
            src = pathlib.Path(d) / "bom.tsv"; src.write_text(BOM_TSV)
            b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if pathlib.Path("/opt/pw-browsers/chromium").is_file() else None)
            pg = b.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.route("https://mdse.test/importer.html", lambda r: r.fulfill(status=200, content_type="text/html", body=HTML.read_text()))
            pg.goto("https://mdse.test/importer.html")
            pg.fill("#whoName", "Pat Example"); pg.click("#whoSave")
            pg.evaluate(SEED)
            # D-0203: in a SharePoint vault only a registered person imports, so this vault has a canonical uid and Pat's person note
            pg.evaluate("""async () => {
              await window.__write('.vault.yaml', 'vault_uid: 20250101000000000examplepat---\\nvault_name: Acme\\nauthor: pat\\nmdse_release: 0.0.0-old\\nschema: mdse-vault/0.1\\ncollaboration: sharepoint\\n');
              await window.__write('99_System/04_People/Pat Example.md', '---\\nname: "Pat Example"\\nauthorCode: examplepat---\\ntimezone: UTC\\npreviousCodes: []\\neaNames: []\\ntags: [person]\\n---\\n# Pat Example\\n');
            }""")
            pg.click("#pick"); pg.wait_for_function("document.getElementById('vaultStatus').textContent.includes('existing vault')")
            pg.wait_for_function("!document.querySelector('main').inert")
            self.assertEqual(pg.locator('#collab option').count(), 1)
            self.assertEqual(pg.locator('#collab').input_value(), 'git')
            pg.wait_for_function("document.getElementById('collabNote').textContent.includes('Legacy SharePoint vault')")
            self.assertEqual(pg.locator('#collabNote button').count(), 0)
            self.assertRegex(pg.evaluate("window.__read('.vault.yaml')"), r"(?m)^collaboration: sharepoint$")
            pg.set_input_files("#bomFile", str(src)); pg.wait_for_function("document.getElementById('bomStatus').textContent.includes('bom.tsv')")
            pg.uncheck("#toolUpd")
            pg.click("#genAdd"); pg.wait_for_function("document.getElementById('genStatus').textContent.includes('work folder')")
            self.assertIsNone(pg.evaluate("window.__readPart('85001-002')"), "a SharePoint vault is not written without a local work folder")
            b.close()
        self.assertEqual(errors, [])
