import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "../src/company_terms.ts";
import { buildResolver } from "../src/ea_mapping.ts";
import { productFamilyOf, salesRoleOf } from "../src/sales_role.ts";
import { ROOT } from "./harness.ts";

const mapping = JSON.parse(readFileSync(ROOT + "governance/schemas/ea-family-mapping.json", "utf8"));
const tags = JSON.parse(readFileSync(ROOT + "governance/schemas/ea-tag-dispositions.json", "utf8"));
const NOTE = `# Company terms

## EA profiles

- Company Profile: Acme Modelling Profile, Acme Old Profile

## EA stereotypes

- Company Requirement: Acme Requirement

## Product families

- Charger words: ROVER, GSE
- Charger prefixes: RV
- BMID words: TRACKER
`;

test("the repository's schemas and defaults hold no company names", () => {
  const all = JSON.stringify(mapping) + JSON.stringify(tags) + T.DEFAULT_COMPANY_TERMS_TEXT;
  assert.ok(all.includes("Company Profile::"), "tags are named for the governed profile");
  assert.ok(all.includes("Requirement:Company Requirement"));
});

test("a vault's note maps the company's own EA names to the governed ones", () => {
  const { terms, problems } = T.parseCompanyTerms(NOTE);
  assert.deepEqual(problems, []);
  assert.equal(T.governedTag("Acme Modelling Profile::Allocation", terms), "Company Profile::Allocation");
  assert.equal(T.governedTag("acme old profile::Note", terms), "Company Profile::Note", "case is ignored");
  assert.equal(T.governedTag("SysML1.4::satisfy", terms), "SysML1.4::satisfy", "other profiles unchanged");
  assert.equal(T.governedTag("Priority", terms), "Priority");
  assert.equal(T.governedStereotype("Acme Requirement", terms), "Company Requirement");
  const r = buildResolver(mapping, terms);
  const hit = r.element("Requirement", "Acme Requirement");
  assert.ok(hit, "the company stereotype finds the governed family");
  assert.equal(hit!.key, "Requirement:Acme Requirement", "the key keeps the model's own name");
  assert.equal(buildResolver(mapping).element("Requirement", "Acme Requirement"), null, "without the note it is an unknown family, never a guess");
});

test("product families come from the terms", () => {
  const { terms } = T.parseCompanyTerms(NOTE);
  assert.equal(productFamilyOf("ROVER 48V CHARGER", terms), "Charger");
  assert.equal(productFamilyOf("RV300 CHARGER", terms), "Charger", "a prefix followed by digits");
  assert.equal(productFamilyOf("TRACKER GATEWAY", terms), "BMID");
  assert.equal(productFamilyOf("KIT TRACKER WITH RADIO", terms), "BMID", "KIT then a family word is the product itself");
  assert.equal(productFamilyOf("KIT FLOOR STAND", terms), "Kit");
  assert.equal(productFamilyOf("ROVER 48V CHARGER"), null, "the defaults do not know the vault's words");
  assert.equal(salesRoleOf({ sold: true, inBom: true, hasParent: false, description: "RV300 CHARGER" }, terms), "product");
});

test("companyTermsOf reads the note from the vault files, else the defaults; bad lines are reported", () => {
  assert.equal(T.companyTermsOf(null).fromVault, false);
  const got = T.companyTermsOf([[T.COMPANY_TERMS_PATH, NOTE + "\n- Stray: x\n"]]);
  assert.equal(got.fromVault, true);
  assert.equal(got.problems.length, 1);
  assert.deepEqual(T.parseCompanyTerms("## Product families\n- Colours: red\n").problems, ['unknown product family line "Colours"']);
});
