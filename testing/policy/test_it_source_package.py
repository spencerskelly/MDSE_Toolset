"""Synthetic package boundaries and tamper tests; no actual repository data."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile
import stat

SCRIPT=Path(__file__).resolve().parents[2]/"scripts/package-it-source.py"
spec=importlib.util.spec_from_file_location("package_it_source",SCRIPT)
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class SourcePackageTests(unittest.TestCase):
    def fixture(self, dest, change=None, extra=None, omit=None, flags=None):
        files={p:b"synthetic" for p in m.REQUIRED}
        files["package.json"]=b'{"version":"0.0.1"}'
        files["package-lock.json"]=b'{"version":"0.0.1"}'
        rows=[{"path":p,"bytes":len(v),"sha256":m.digest(v)} for p,v in sorted(files.items())]
        manifest={"schema":1,"kind":"mdse-it-source-candidate","release":"0.0.1","sourceCommit":"a"*40,
                  "desktopQualified":False,"productionApproved":False,"files":rows}
        if flags:
            manifest.update(flags)
        if change:
            files.update(change)
        if omit:
            del files[omit]
        with zipfile.ZipFile(dest,"x") as z:
            for p,v in files.items():
                z.writestr(m.entry(p),v)
            z.writestr(m.entry(m.MANIFEST),json.dumps(manifest))
            if extra:
                info,data=extra
                z.writestr(info,data)

    def test_scope(self):
        for p in ["tools/core/src/example.ts","docs/product-definition/03_Requirements.md","docs/development/FLOW_UPDATE_CLOSEOUT.md","testing/fixtures/synthetic-ea/make_qeax.mjs","scripts/package-it-source.py"]:
            self.assertTrue(m.allowed(p),p)
        for p in ["docs/REBASELINE.md","CHANGELOG.md","docs/history/REBASELINE_CHECKPOINT_THROUGH_0.20.145.md","testing/REAL_DATA_TEST_LOG.md","migration/source-inventory.json","tools/private/input.md","tools/test.xlsx","tools/fixture.node","tools/.obsidian/config.json"]:
            self.assertFalse(m.allowed(p),p)

    def test_valid_extract_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);z=root/"valid.zip";dest=root/"extracted"
            self.fixture(z)
            self.assertFalse(m.verify_archive(z,dest)["productionApproved"])
            self.assertEqual((dest/"package.json").read_bytes(),b'{"version":"0.0.1"}')
            with self.assertRaisesRegex(ValueError,"new directory"):
                m.verify_archive(z,dest)

    def test_tamper_missing_and_release_claim(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            for i,kwargs in enumerate([{"change":{"package.json":b"changed"}},{"omit":"package.json"},{"flags":{"productionApproved":True}}]):
                z=root/("test"+str(i)+".zip");self.fixture(z,**kwargs)
                dest=root/("out"+str(i))
                with self.assertRaises(ValueError):
                    m.verify_archive(z,dest)
                self.assertFalse(dest.exists())

    def test_unsafe_extra_paths(self):
        with tempfile.TemporaryDirectory() as d:
            for i,p in enumerate(["../escape","TOOLS/core/src/example.ts","tools/core/src/workspace_coordination.ts/child","tools/extra.txt"]):
                z=Path(d)/("test"+str(i)+".zip");self.fixture(z,extra=(m.entry(p),b"x"))
                with self.assertRaises(ValueError):
                    m.verify_archive(z)
            z=Path(d)/"link.zip"
            link=m.entry("tools/link");link.external_attr=(stat.S_IFLNK|0o777)<<16
            self.fixture(z,extra=(link,b"target"))
            with self.assertRaisesRegex(ValueError,"nonregular"):
                m.verify_archive(z)

if __name__=="__main__":
    unittest.main()
