"""Test the validation topology, not GitHub notification settings or release approval."""
import pathlib
import unittest
import yaml

ROOT = pathlib.Path(__file__).resolve().parents[2] / ".github" / "workflows"

def load(name):
    return yaml.load((ROOT / name).read_text(encoding="utf-8"), Loader=yaml.BaseLoader)

class WorkflowPolicy(unittest.TestCase):
    def test_no_duplicate_pull_request_or_legacy_build_triggers(self):
        for name in ("ci.yml", "cross-platform-import.yml", "operational-package.yml", "version-policy.yml"):
            self.assertEqual(set(load(name)["on"]), {"workflow_call"}, name)
        self.assertFalse((ROOT / "rebaseline-paired-build.yml").exists())

    def test_development_and_qualification_are_distinct(self):
        dev, qual = load("development.yml"), load("qualification.yml")
        self.assertEqual(set(dev["on"]), {"push"})
        self.assertEqual(set(dev["on"]["push"]["branches"]), {"work/**", "rebaseline/source-import"})
        self.assertEqual(set(qual["on"]["push"]["branches"]), {"main", "qualification/**"})
        self.assertNotIn("pull_request", qual["on"])
        self.assertEqual(dev["permissions"]["contents"], "read")
        self.assertEqual(qual["permissions"]["contents"], "read")
        self.assertEqual(dev["concurrency"]["cancel-in-progress"], "true")

    def test_development_checks_paired_runtime_floor_on_work_and_integration(self):
        steps = load("development.yml")["jobs"]["validate"]["steps"]
        step = next(s for s in steps if s.get("name") == "Compare versions to the last paired candidate and main")
        run = step["run"]
        self.assertIn('refs/heads/work/*', run)
        self.assertIn('git merge-base HEAD origin/rebaseline/source-import', run)
        self.assertIn('candidate_base="$MDSE_PREVIOUS_SHA"', run)
        self.assertIn('git log -1 --format=%H "$candidate_base"', run)
        self.assertIn('git merge-base --is-ancestor "$paired" HEAD', run)
        self.assertIn('node scripts/check-versions.mjs --base "$paired"', run)
        self.assertNotIn('continue-on-error', step)

    def test_native_investigation_is_deliberate_and_read_only(self):
        flow = load("windows-provider-investigation.yml")
        self.assertEqual(set(flow["on"]), {"push"})
        self.assertEqual(flow["on"]["push"]["branches"], ["investigation/windows-provider/*"])
        self.assertEqual(flow["permissions"]["contents"], "read")
        self.assertEqual(flow["jobs"]["electron"]["needs"], "current-provider")
        for job in flow["jobs"].values():
            self.assertNotIn("permissions", job)
            self.assertNotIn("continue-on-error", job)
            for step in job["steps"]:
                self.assertNotIn("repository", step.get("with", {}))
                self.assertNotIn("continue-on-error", step)
        self.assertTrue(any("-CurrentSource" in s.get("run","") for s in flow["jobs"]["current-provider"]["steps"]))

    def test_build_precedes_tests_and_packaging_precedes_publication(self):
        jobs = load("development.yml")["jobs"]
        steps = jobs["validate"]["steps"]
        build = next(i for i,s in enumerate(steps) if "npm run build\n" in s.get("run",""))
        self.assertIn("npm test", steps[build]["run"])
        package = next(i for i,s in enumerate(steps) if "scripts/test-operational-package.mjs" in s.get("run",""))
        self.assertGreater(package, build)
        source = next(i for i,s in enumerate(steps) if "package-it-source.py build" in s.get("run",""))
        self.assertGreater(source, package)
        self.assertIn("npm run check:importer", steps[source]["run"])
        evidence = next(i for i,s in enumerate(steps) if "package-qualification.py build" in s.get("run",""))
        self.assertGreater(evidence, source)
        self.assertIn("package-qualification.py verify", steps[evidence]["run"])
        pub = jobs["publish-paired"]
        self.assertEqual(pub["needs"], "validate")
        self.assertIn("refs/heads/rebaseline/source-import", pub["if"])
        self.assertEqual(pub["permissions"]["contents"], "write")
        self.assertFalse(any(s.get("continue-on-error") == "true" for s in steps+pub["steps"]))

    def test_committed_evaluation_package_is_delivered_without_release_authority(self):
        jobs = load("development.yml")["jobs"]
        steps = jobs["validate"]["steps"]
        smoke = next(i for i,s in enumerate(steps) if "scripts/test-operational-package.mjs" in s.get("run",""))
        zip_step = next(i for i,s in enumerate(steps) if s.get("name") == "Create exact paired evaluation ZIP")
        self.assertGreater(zip_step, smoke)
        self.assertIn('test "$(git rev-parse HEAD)" = "$PAIRED_SHA"', steps[zip_step]["run"])
        self.assertEqual(steps[zip_step]["env"]["PAIRED_SHA"], "${{ steps.pair.outputs.paired_sha }}")
        self.assertNotIn("if", steps[zip_step+1])
        self.assertIn("steps.pair.outputs.paired_sha", steps[zip_step+1]["with"]["name"])
        bundle = next(s for s in steps if s.get("with", {}).get("name") == "reviewed-runtime-bundle")
        self.assertIn("steps.pair.outputs.paired_sha != github.sha", bundle["if"])
        self.assertIn("mdse-operational-evaluation-", steps[zip_step+1]["with"]["name"])
        windows = jobs["pilot-windows-package"]
        self.assertEqual(windows["needs"], "validate")
        self.assertIn("refs/heads/work/rebaseline-lifecycle-integrity", windows["if"])
        self.assertIn("refs/heads/rebaseline/source-import", windows["if"])
        self.assertTrue(any("$manifest.sourceCommit -cne $env:PAIRED_SHA" in s.get("run","") for s in windows["steps"]))
        self.assertEqual(windows["runs-on"], "windows-2025")
        self.assertNotIn("permissions", windows)
        self.assertTrue(any("Get-FileHash" in s.get("run","") and "test-operational-package.mjs" in s.get("run","") for s in windows["steps"]))
        self.assertTrue(any("package-operational-zip.py" in s.get("run","") for s in load("operational-package.yml")["jobs"]["package"]["steps"]))

    def test_qualification_requires_all_existing_gates(self):
        jobs = load("qualification.yml")["jobs"]
        self.assertEqual(set(jobs["gate"]["needs"]), {"version","committed-runtime","source","native","package"})
        for name in ("source", "native", "package"):
            self.assertEqual(set(jobs[name]["needs"]), {"version","committed-runtime"})
            self.assertNotIn("continue-on-error", jobs[name])
        self.assertIn("test \"$result\" = success || exit 1", jobs["gate"]["steps"][0]["run"])
        self.assertIn("windows-2025", load("cross-platform-import.yml")["jobs"]["importer-os"]["strategy"]["matrix"]["os"])
        self.assertIn("parser", load("ci.yml")["jobs"])
        self.assertNotIn("if", load("ci.yml")["jobs"]["parser"])

if __name__ == "__main__":
    unittest.main()
