// The Workbench, Testbench and Importer bundles concatenate modules in a fixed ORDER and strip their
// imports. A name imported from a module that is not bundled fails only at run time (for example a schema-3
// import record read as unfinished in the Workbench, 0.20.73-0.20.75). This checks every imported name is defined.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const bundles = [
  // Known before 2026-12-09: declared in a multi-name `const` (RETIRED_COLOR, MISSING_COLOR) or supplied by the build (GUIDE).
  { build: "tools/workbench/build.mjs", list: "ORDER", base: "tools/workbench/src", known: ["RETIRED_COLOR", "MISSING_COLOR", "GUIDE"] },
  // Known before 2026-12-09, not yet investigated: Testbench bundles views.ts and flows_ui.ts without compare.ts and redlines.ts.
  { build: "tools/testbench/build.mjs", list: "ORDER", base: "tools/testbench", known: [] },
  { build: "tools/importer/build.mjs", list: "TS_ORDER", base: "tools/importer/src" },
];
for (const b of bundles) test(`${b.build}: every imported module is bundled earlier`, () => {
  const src = fs.readFileSync(path.join(root, b.build), "utf8");
  const m = new RegExp(`const ${b.list} = \\[([^\\]]*)\\]`).exec(src);
  assert.ok(m, "order list not found");
  const names = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
  const files = names.map((n) => path.normalize(path.join(root, b.base, n + ".ts")));
  const bundled = files.filter((f) => fs.existsSync(f)), defined = new Set();
  for (const f of bundled) for (const d of fs.readFileSync(f, "utf8").matchAll(/(?:^|[\s;(])(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)) defined.add(d[1]);
  for (const extra of b.alsoDefinedIn ?? []) for (const d of fs.readFileSync(path.join(root, extra), "utf8").matchAll(/(?:^|[\s;(])(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)) defined.add(d[1]);
  const problems = [];
  for (const f of bundled) {
    for (const imp of fs.readFileSync(f, "utf8").matchAll(/^import \{([^}]*)\} from "(\.{1,2}\/[^"]+\.ts)";/gm))
      for (const spec of imp[1].split(",").map((x) => x.trim()).filter(Boolean)) {
        if (spec.startsWith("type ")) continue;
        const name = spec.split(/\s+as\s+/)[0].trim();
        if (!defined.has(name) && !(b.known ?? []).includes(name)) problems.push(`${path.relative(root, f)} uses ${name} from ${imp[2]}, which the bundle does not define`);
      }
  }
  assert.deepEqual(problems, []);
});
