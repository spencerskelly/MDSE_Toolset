#!/usr/bin/env node
// Inline the core, reader and class table into one self-contained HTML file.
// `--check` exits 1 if the committed output is stale (used in CI).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { inlineScriptJson } from "./inline-script-json.mjs";
import { fileURLToPath } from "node:url";
import { stripTypeScriptTypes } from "node:module";
import { renderTranslationDoc } from "./src/translation.ts";
import { buildBaseVault, allPayloads } from "../base-vault/src/base_vault.ts";
const here = path.dirname(fileURLToPath(import.meta.url));
const rd = (p) => fs.readFileSync(path.join(here, p), "utf8");
const strip = (s) => s.replace(/\nif \(typeof module !== "undefined"\)[^\n]*\n?$/, "\n");   // CommonJS export lines have no place in a page
// TypeScript modules -> one plain script: imports and `export` removed, types stripped (erasable syntax only).
const TS_ORDER = ["../../core/src/portable_locations", "../../core/src/personal_identity", "sha256", "ea_source", "company_terms", "ea_mapping", "identity", "naming", "sysml", "notes", "csv", "merge", "translation", "vault_update", "../../core/src/bom_own", "../../core/src/transaction", "../../core/src/deployment_journal", "bom_taxonomy", "bom_category", "bom_docs", "sales", "sales_role", "bom", "../../core/src/import_reconciliation", "bom_update", "bom_review", "import_pipeline", "run", "import_check", "preflight", "../../core/src/legacy_import_journal", "../../core/src/note_refs", "../../core/src/part_identity_migration", "../../core/src/browser_journal_holds", "../../core/src/import_receipt", "../../core/src/vault_migrations", "../../core/src/vault_exchange", "../../core/src/vault_bring_in", "workspace_guard", "../../core/src/document_identity", "../../core/src/ea_import_evidence", "../../core/src/bom_placement_routes", "../../core/src/import_package"];
const stripModule = (n) => {
  const code = rd(`src/${n}.ts`).replace(/^import [^;]*;\s*$/gm, "").replace(/^export type \{[^}]*\}( from [^;]*)?;\s*$/gm, "").replace(/^export (?=(async |function|const|class|interface|type))/gm, "");
  return `/* ${n}.ts */\n` + stripTypeScriptTypes(code, { mode: "strip" });
};
/* D-0209: Workbench modules the importer reuses keep their own scope (their top-level names clash with the importer's); only the listed names are exposed. */
const SCOPED = [{ modules: ["../../workbench/src/sysml_lang", "../../workbench/src/sysml_scan", "../../workbench/src/index"], expose: ["buildIndex", "scanSysml"] }, { modules: ["abstract_catalog_review", "enhancement_contract"], expose: ["auditAbstractCatalog", "additiveCatalogCandidates", "resolveAdditiveCatalog", "preflightEnhancement", "reviewEnhancementForBom"] }, { modules: ["bom_document_collection"], expose: ["planBomDocuments"] }, { modules: ["bom_document_storage"], expose: ["observeDocumentRoot", "reviewDocumentStorage", "documentLocationMap"] }, { modules: ["../../workbench/src/ext_files", "bom_document_association", "../../workbench/src/effective_parameters", "part_refresh_bundle", "part_refresh_review"], expose: ["previewDocumentAssociations","validatePartRefreshRequest","collectPartRefreshEvidence","makePartRefreshManifest","reviewPartRefreshProposals","compileReviewedPartRefresh","PART_REFRESH_AI_INSTRUCTIONS"] }, { modules: ["bom_document_register"], expose: ["registerInventoryDraft"] }, { modules: ["bom_enhancement_compile"], expose: ["compileFreshBomEnhancements", "reconcileExistingBomEnhancements"] }, { modules: ["bom_placement"], expose: ["planBomPlacement","remapFreshPlacementAudit"] }];
const bundleTs = () => [...TS_ORDER.map(stripModule), ...SCOPED.map((g) => `const { ${g.expose.join(", ")} } = (() => {\n${g.modules.map(stripModule).join("\n")}\nreturn { ${g.expose.join(", ")} };\n})();`)].join("\n");
const classes = JSON.parse(rd("../core/src/classes.json"));
const RELEASE = JSON.parse(fs.readFileSync(path.join(here, "../../package.json"), "utf8")).version ?? "0.0.0-dev";
const importerMeta = JSON.parse(rd("version.json"));
const IMPORTER_VERSION = importerMeta.version;
const parts = { WORKSPACE_PROFILE: inlineScriptJson(JSON.parse(rd("../../governance/schemas/workspace-layout.0.2.candidate.json"))), ENHANCEMENT_CONTRACT: inlineScriptJson(JSON.parse(rd("../../governance/schemas/enhancement-contract.candidate.json"))), IMPORTER_VERSION: inlineScriptJson(IMPORTER_VERSION), IMPORTER_HISTORY: inlineScriptJson(importerMeta.history), RELEASE: inlineScriptJson(RELEASE), IMPORTER: bundleTs(), TAGS: inlineScriptJson(JSON.parse(fs.readFileSync(path.join(here, "../../governance/schemas/ea-tag-dispositions.json"), "utf8"))), MAPPING: inlineScriptJson(JSON.parse(fs.readFileSync(path.join(here, "../../governance/schemas/ea-family-mapping.json"), "utf8"))),
  BASEVAULT: inlineScriptJson(buildBaseVault({ root: path.join(here, "../.."), release: JSON.parse(fs.readFileSync(path.join(here, "../../package.json"), "utf8")).version ?? "0.0.0-dev", classes, plugins: allPayloads(path.join(here, "../..")) })),
   READER: strip(rd("src/qeax_reader.js")), XLSX: strip(rd("src/xlsx_reader.js")), CORE: strip(rd("../core/src/mdse_core.js")), CLASSES: inlineScriptJson(JSON.parse(rd("../core/src/classes.json"))), CONTRACT: inlineScriptJson(fs.readFileSync(path.join(here, "../../docs/VAULT_DATA_CONTRACT.md"), "utf8")) };
const version = crypto.createHash("sha256").update(Object.values(parts).join("\0") + rd("src/importer.template.html")).digest("hex").slice(0, 10);
let html = rd("src/importer.template.html");
for (const [k, v] of Object.entries(parts)) html = html.replace(`/*@@${k}@@*/`, () => v);
html = html.replace("/*@@BUILD@@*/", () => `build ${version}`);
if (/\/\*@@\w+@@\*\//.test(html)) { console.error("unreplaced placeholder"); process.exit(1); }
// Check the script boundaries as HTML sees them, not only the source bundles.
const template = rd("src/importer.template.html");
const opens = text => [...text.matchAll(/<script(?=[\s/>])/gi)].length;
const closes = text => [...text.matchAll(/<\/script(?=[\s/>])/gi)].length;
// JSON payloads cannot introduce raw "<"; source modules must not add
// nested script tags either. Failing here prevents publishing a broken page.
if(opens(html)!==opens(template)||closes(html)!==closes(template))throw Error("Unexpected HTML script boundary in generated Importer");
let parsed=0;
for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script\s*>/gi)){new vm.Script(match[1],{filename:"mdse_importer.inline-"+(++parsed)+".js"});}
if(parsed!==closes(template))throw Error("Incomplete Importer script extraction");
const transDoc = renderTranslationDoc(JSON.parse(fs.readFileSync(path.join(here, "../../governance/schemas/ea-family-mapping.json"), "utf8")));
const transOut = path.join(here, "TRANSLATION.md");
const out = path.join(here, "dist/mdse_importer.html");
if (process.argv.includes("--check")) {
  if (!fs.existsSync(transOut) || fs.readFileSync(transOut, "utf8") !== transDoc) { console.error("tools/importer/TRANSLATION.md is out of date; run: npm run build:importer"); process.exit(1); }
  if (!fs.existsSync(out) || fs.readFileSync(out, "utf8") !== html) { console.error("dist/mdse_importer.html is out of date; run: npm run build:importer"); process.exit(1); }
  console.log("importer html is current (" + version + ")");
} else { fs.writeFileSync(transOut, transDoc); fs.writeFileSync(out, html); console.log(`wrote ${path.relative(process.cwd(), out)} (${(html.length / 1024).toFixed(0)} KiB, ${version})`); }
