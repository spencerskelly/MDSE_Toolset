/* Sales role and product family (draft, owner decisions of 2026-11-08; no rule number yet).
 * `salesRole` says how a part number earns its place in the ledger and the BOMs: product, spare, or PIA (part in assembly).
 * A product's category is its family (Charger, BMID, Kit) instead of the word table of bom_category.ts. The family applies to a sold top-level part only:
 * on every top-level part it would label cables and old sub-assemblies that happen to use a family word (339 unsold top-level parts in the real BOM set, checked 2026-11-08). */
import { DEFAULT_COMPANY_TERMS } from "./company_terms.ts";
import type { CompanyTerms } from "./company_terms.ts";
export type SalesRole = "product" | "spare" | "PIA";
export type ProductFamily = "Charger" | "BMID" | "Kit";

/* D-0174: the family words are company terms (Company Terms note in the vault); the defaults are made up.
 * Whole words, or words that start with a prefix followed by digits (QRT27, KTR420). */
export function productFamilyOf(description: string, t: CompanyTerms = DEFAULT_COMPANY_TERMS): ProductFamily | null {
  const bmid = new Set(t.bmidWords), charger = new Set(t.chargerWords), prefix = t.chargerPrefixes.length ? new RegExp(`^(${t.chargerPrefixes.map((x) => x.replace(/[^A-Z0-9]/g, "")).filter(Boolean).join("|")})\\d`) : null;
  const words = description.toUpperCase().match(/[A-Z][A-Z0-9]*/g) ?? [];
  const ofWord = (w: string | undefined): ProductFamily | null => (w === undefined ? null : bmid.has(w) ? "BMID" : charger.has(w) || (prefix?.test(w) ?? false) ? "Charger" : null);
  /* A kit is an accessory kit (floor stand, sensor, dongle, bracket) unless the word right after KIT is a family word: KIT <BMID word> ... is the BMID itself. A description that starts with KIT is a Kit; then BMID words; then charger words. */
  if (words[0] === "KIT") return ofWord(words[1]) ?? "Kit";
  if (words.some((w) => bmid.has(w))) return "BMID";
  if (words.some((w) => ofWord(w) === "Charger")) return "Charger";
  return null;
}

export interface SalesRoleInput {
  sold: boolean;       // the part number has counted sales in the ledger
  inBom: boolean;      // the part number is in the BOMs read
  hasParent: boolean;  // some assembly in the BOMs uses it
  description: string; // from the BOM; "" when the part is in no BOM
}
/** product: sold, top-level, and in a family. spare: any other sold part, including a sold part found in no BOM (until more kinds are identified). PIA: not sold, used in an assembly. Not sold and top-level: no role. */
export function salesRoleOf(i: SalesRoleInput, t: CompanyTerms = DEFAULT_COMPANY_TERMS): SalesRole | null {
  if (i.sold) return i.inBom && !i.hasParent && productFamilyOf(i.description, t) !== null ? "product" : "spare";
  return i.inBom && i.hasParent ? "PIA" : null;
}
/** The category a sold top-level part gets in place of the word table's; null when the part keeps the table's category. */
export function salesCategoryOf(i: SalesRoleInput, t: CompanyTerms = DEFAULT_COMPANY_TERMS): ProductFamily | null {
  return i.sold && i.inBom && !i.hasParent ? productFamilyOf(i.description, t) : null;
}
