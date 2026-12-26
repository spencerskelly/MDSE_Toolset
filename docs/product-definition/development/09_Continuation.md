# Continuation instructions

The newest source is 0.20.176 in the repository. Start from the latest commit on its development branch, then follow the steps from "Set up and test". All suites pass, including `check:types` and `test:oracles`. `npm run bump` works in the repository. The rest of this page also covers the last full transfer package, 0.20.172, where 18 browser tests and the type check still failed.

For the session that continues after 0.20.172. The transfer package is enough; no chat history or older repository is needed.

## Start

1. Check `SHA256SUMS.txt` in the transfer package. Extract the candidate and check its own `SHA256SUMS.txt`.
2. Extract `MDSE_Toolset_Source_0.20.172.zip` into an empty folder outside any engineering vault or synchronized folder. Check every file against `package-manifest.json`.
3. Delete `package-manifest.json` from the working copy. The exporter generates it and rejects an existing one.
4. Run `git init`, commit the exact files as the baseline, tag it, and create a work branch.
5. Follow the [AI development protocol](07_AI_Development_Protocol.md).

## Set up and test

Node 22 and Python 3 are required. The browser tests also need the packages in `testing/requirements.txt` and Chromium.

```sh
npm ci
npm run build
npm run test:core
npm run test:workbench
npm run test:testbench
npm run test:importer
npm run test:bootstrap
npm run test:versions
npm run test:fixtures
npm run check:guides
npm run check:workbench
npm run check:testbench
npm run check:importer
npm run check:rules
npm run check:language
npm run check:relationships
npm run check:ea-paths
npm run check:locations
```

The suites are independent and can run in parallel after the build. `npm run check:types` and 18 tests in `npm run test:oracles` fail for the known reasons in the [qualification register](06_Qualification_Register.md). Compare against that list; do not hide a new failure behind it.

`npm run test:versions` needs a Git repository. In an extracted archive without Git, an administrative deployment test is expected to refuse.

## Package

Commit everything, then run `python3 scripts/package-it-source.py build --help` and write the output outside the repository. The exporter includes only allowlisted paths, so check that new files are present. `scripts/bump.mjs` needs a changelog that this source does not contain; update the versions by hand and run `node scripts/check-versions.mjs`.

## First task

Ask the owner for the completed [walkthrough records](../../distribution/Walkthroughs/README.md) and follow "Next work" in [status and roadmap](05_Status_and_Roadmap.md). If there are no records yet, start with items 3 and 5, which need neither a desktop nor a decision to begin.

Do not enable Setup or Failure Mode revisions as a side effect of other work.
