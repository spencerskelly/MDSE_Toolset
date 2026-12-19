"""Synthetic qualification package status/integrity tests."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

spec=importlib.util.spec_from_file_location("qualification",Path(__file__).resolve().parents[2]/"scripts/package-qualification.py")
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
S="a"*40
class QualificationTests(unittest.TestCase):
    def fixture(self,p,change=None,tamper=False,it_hash="c"*64):
        pin={"sourceCommit":S,"release":"0.0.1","productionApproved":False}
        values={"development-evidence.json":dict(pin,fullQualificationRun=False,openQualificationGates=m.OPEN,developmentChecks=m.CHECKS),
                "operational-package-manifest.json":pin,"it-source-package-manifest.json":pin,
                "acceptance-status.json":{"sourceCommit":S,"gateCount":26,"rows":[{"id":"AC-%03d"%i,"candidateAcceptance":"pending"} for i in range(1,27)],"candidatePassed":0,"readyForProduction":False,"readyForPilot":False},
                "security-review.json":{"sourceCommit":S,"vulnerabilityReview":"not-run","licenseReview":"pending","sbomCoverage":"partial"},
                "dependency-inventory.json":{"sourceCommit":S,"components":[]},
                "sbom.cdx.json":{"bomFormat":"CycloneDX","components":[]}}
        values["development-evidence.json"]["operationalManifestSha256"]=m.digest(m.data(pin))
        values["development-evidence.json"]["itSourceZipSha256"]=it_hash
        if change:
            name,updates=change;values[name]={**values[name],**updates}
        files={n:m.data(v) for n,v in values.items()}
        files["README.md"]=b"synthetic"
        manifest=dict(pin,schema=1,kind="mdse-qualification-evidence-candidate",qualificationComplete=False,
                      files=[{"path":n,"bytes":len(v),"sha256":m.digest(v)} for n,v in sorted(files.items())])
        if tamper:
            files["README.md"]=b"changed"
        with zipfile.ZipFile(p,"x") as z:
            for n,v in files.items():z.writestr(m.source_package.entry(n),v)
            z.writestr(m.source_package.entry(m.MANIFEST),m.data(manifest))
    def test_valid_evidence_and_tamper(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/"ok.zip";self.fixture(p)
            self.assertFalse(m.verify(p)["productionApproved"])
            p=Path(d)/"bad.zip";self.fixture(p,tamper=True)
            with self.assertRaisesRegex(ValueError,"hash mismatch"):m.verify(p)
    def test_reject_mismatched_pin_and_false_claims(self):
        cases=[("it-source-package-manifest.json",{"sourceCommit":"b"*40}),
               ("development-evidence.json",{"fullQualificationRun":True}),
               ("security-review.json",{"vulnerabilityReview":"passed"}),
               ("acceptance-status.json",{"candidatePassed":26})]
        with tempfile.TemporaryDirectory() as d:
            for i,change in enumerate(cases):
                p=Path(d)/("%d.zip"%i);self.fixture(p,change)
                with self.assertRaises(ValueError):m.verify(p)
    def test_companion_pair_and_mismatch(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);op=root/"operational";op.mkdir();it=root/"it.zip";q=root/"q.zip"
            pin={"sourceCommit":S,"release":"0.0.1","productionApproved":False}
            raw=m.data(pin)
            (op/"package-manifest.json").write_bytes(raw)
            with zipfile.ZipFile(it,"x") as z:
                z.writestr(m.source_package.MANIFEST,raw)
            self.fixture(q,it_hash=m.filehash(it))
            # The actual source and operational content verifiers are exercised
            # on real generated packages by the consolidated CI build step.
            with patch.object(m.subprocess,"run") as run, patch.object(m.source_package,"verify_archive",return_value=pin):
                self.assertFalse(m.verify_pair(q,op,it)["productionApproved"])
                args,kwargs=run.call_args
                self.assertEqual(kwargs["cwd"],m.ROOT)
                self.assertTrue(kwargs["check"])
                self.assertIn("./scripts/package-integrity.mjs",args[0][3])
                (op/"package-manifest.json").write_bytes(raw+b" ")
                with self.assertRaisesRegex(ValueError,"operational companion manifest mismatch"):
                    m.verify_pair(q,op,it)
                (op/"package-manifest.json").write_bytes(raw)
                with it.open("ab") as f:
                    f.write(b"changed")
                with self.assertRaisesRegex(ValueError,"IT source companion archive hash mismatch"):
                    m.verify_pair(q,op,it)
    def test_acceptance_does_not_inherit_prior_pass(self):
        reg={"schema":1,"reviewedSource":"b"*40,"rows":[{"id":"AC-%03d"%i,"area":"synthetic","level":"pilot","implementation":"partial","acceptance":"passed"} for i in range(1,27)]}
        result=m.acceptance_status(reg,S)
        self.assertEqual(result["candidatePassed"],0)
        self.assertTrue(all(r["candidateAcceptance"]=="pending" for r in result["rows"]))
        self.assertFalse(result["readyForProduction"])
if __name__=="__main__":unittest.main()
