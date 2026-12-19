/* BOM part classification (D-0192): a level from structural and commercial evidence and a category (the BOM file's `category` column, else the words of the description).
 * The two decide the folder `BOM/Parts/<Product|Assembly|Part>/<category>` (BOM-041); `bomCategory`, `bomRole`, `level` and `makeBuy` are the properties a person or a tool queries.
 * Rules are ordered and the first with a word in the description wins. Words are whole words of letters and digits, upper-cased. */
export interface CategoryRule { category: string; words: string[]; also?: string[]; /** D-0208: the part type (folder) of this subtype; a rule with an empty category places only the type. */ type?: string }   // also: other names for the same category (D-0144)
/* D-0208: the table is the owner's all-BOMs classification: subtypes (bomCategory) with their type (the folder), generated into bom_taxonomy.ts.
 * A word written ^WORD counts only as the first word of a description; the first word decides first, then the word nearest the start (BOM-063). */
import { BOM_TAXONOMY_RULES } from "./bom_taxonomy.ts";
export const DEFAULT_CATEGORY_RULES: CategoryRule[] = BOM_TAXONOMY_RULES;
export const NO_CATEGORY = "Uncategorized";
export type BomRole = "final" | "sub" | "part" | "unused";
export type MakeBuy = "make" | "buy" | "other";
export type BomLevel = "product" | "assembly" | "part";

/** The rule a description matches: its first word against ^words, then the word nearest the start against plain words (D-0144, D-0208). */
function bomMatch(description: string, rules: CategoryRule[]): CategoryRule | null {
  const t = description.toUpperCase().match(/[A-Z][A-Z0-9]+/g) ?? [];
  if (t[0]) { const f = "^" + t[0]; for (const r of rules) if (r.words.includes(f)) return r; }
  for (const x of t) for (const r of rules) if (r.words.includes(x)) return r;
  for (const x of t.slice(1)) for (const r of rules) if (r.words.includes("^" + x)) return r;   // a first-word word later in the description, after every plain word
  return null;
}
export function bomCategoryOf(description: string, rules: CategoryRule[] = DEFAULT_CATEGORY_RULES): string {
  return bomMatch(description, rules.filter((r) => r.category))?.category ?? NO_CATEGORY;
}
/** D-0208: subtype and type from the description: a subtype rule gives both; else a type-only rule gives the type. */
export function bomClassify(description: string, rules: CategoryRule[] = DEFAULT_CATEGORY_RULES): { category: string; type: string } {
  const s = bomMatch(description, rules.filter((r) => r.category));
  if (s) return { category: s.category, type: s.type ?? "" };
  return { category: NO_CATEGORY, type: bomMatch(description, rules.filter((r) => !r.category))?.type ?? "" };
}
/** A name made safe for a folder: no reserved characters, no trailing dot or space (D-0204). */
export const bomFolderName = (t: string): string => t.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).replace(/[. ]+$/, "");
/** D-0208: the type of a subtype the table knows (by name or an also name), or "". */
export function bomTypeOfCategory(category: string, rules: CategoryRule[] = DEFAULT_CATEGORY_RULES): string {
  const k = category.trim().toLowerCase(); if (!k) return "";
  return rules.find((r) => r.category && r.type && (r.category.toLowerCase() === k || !!r.also?.some((a) => a.toLowerCase() === k)))?.type ?? "";
}
/** final: has child lines and no parent in the BOMs read; sub: has both; part: no child lines, used somewhere; unused: neither. */
export const bomRoleOf = (hasChildren: boolean, hasParent: boolean): BomRole => (hasChildren ? (hasParent ? "sub" : "final") : hasParent ? "part" : "unused");
/** BOM-061: `make` and `buy` as read from the source column (case and outer spaces ignored); anything else, or nothing, is `other`. */
/** BOM-061 (D-0172): `make` and `buy` as read; a blank or `null` value gives none (no `makeBuy` is written); any other value is `other`. */
export const bomMakeBuyOf = (source: string): MakeBuy | null => { const t = source.trim().toLowerCase(); return t === "buy" || t === "make" ? t : !t || t === "null" ? null : "other"; };
/** D-0192: structural role alone cannot establish a sold product. */
export const bomLevelOf = (role: BomRole, productEvidence = false): BomLevel => productEvidence ? "product" : role === "final" || role === "sub" ? "assembly" : "part";
const LEVEL_FOLDER: Record<BomLevel, string> = { product: "Product", assembly: "Assembly", part: "Part" };
/** BOM-062 (D-0141): the category a BOM file names. The table's spelling when it has the category (case ignored); otherwise the name as written, trimmed and made safe for a folder name, with the first spelling met kept for every later case variant (`seen`). Empty gives null. "Uncategorized" is accepted. */
export function bomNamedCategory(named: string, rules: CategoryRule[], seen?: Map<string, string>): string | null {
  const t = named.trim().replace(/\s+/g, " "); if (!t) return null;
  const k = t.toLowerCase();
  if (k === NO_CATEGORY.toLowerCase()) return NO_CATEGORY;
  // a folder name: no reserved characters, and (Windows) no trailing dot or space, also after the 60-character cut
  const safe = t.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60).replace(/[. ]+$/, "");
  // the table's spelling wins; a name matches as written or in its folder form ("Bracket / Mount" is "Bracket Mount", D-0204)
  const ks = safe.toLowerCase(), hit = (n: string): boolean => { const x = n.toLowerCase(); return x === k || x === ks; };
  const inTable = rules.find((r) => hit(r.category) || r.also?.some(hit))?.category;
  if (inTable) return inTable;
  if (!safe) return null;
  if (!seen) return safe;
  if (!seen.has(k)) seen.set(k, safe);
  return seen.get(k)!;
}
/** True when the category is one the table knows (so it needs no new-category notice). */
export const bomCategoryInTable = (named: string, rules: CategoryRule[]): boolean => { const k = named.trim().toLowerCase(); return k === NO_CATEGORY.toLowerCase() || rules.some((r) => r.category.toLowerCase() === k || !!r.also?.some((a) => a.toLowerCase() === k)); };
/** The folder of a part under `dir` (default BOM): level, then category (BOM-041). */
export const bomPartFolder = (dir: string, level: BomLevel, category: string): string => `${dir}/Parts/${LEVEL_FOLDER[level]}${category ? "/" + category : ""}`;   // D-0206: a top assembly that is no product has no category folder

/** D-0206: the product lines. Only an assembly whose description starts with one of them (after SYS/SYSTEM or ASSY/ASSEMBLY, D-0208) is a Product; the line is its folder.
 * An entry may list other spellings in brackets: `Powerstation (PWR STN, POWER STATION)`. */
export const DEFAULT_PRODUCT_LINES = ["ProCore", "DVS", "MVS", "BMID", "SVS", "PosiGuard", "ELT", "RVX", "PT3", "PT4", "Powerstation (PWR STN, POWER STATION)"];
const productEntry = (e: string): { name: string; spellings: string[][] } => {
  const m = /^([^()]+?)\s*(?:\(([^()]*)\))?$/.exec(e.trim()); const name = (m?.[1] ?? e).trim();
  return { name, spellings: [name, ...(m?.[2] ?? "").split(",")].map((x) => x.toUpperCase().match(/[A-Z0-9]+/g) ?? []).filter((x) => x.length) };
};
export function bomProductLine(description: string, lines: string[] = DEFAULT_PRODUCT_LINES): string | null {
  const t = description.toUpperCase().match(/[A-Z0-9]+/g) ?? [];
  while (t.length && /^(SYS|SYST|SYSTEM|ASSY|ASSEMBLY)$/.test(t[0]!)) t.shift();
  if (!t[0]) return null;
  for (const e of lines.map(productEntry)) for (const sp of e.spellings) {
    if (sp.length > 1) { if (sp.every((w, i) => t[i] === w)) return e.name; continue; }
    // one word: the name, or the name followed by a model number (DVS150, SVS100N; MVS-800 reads as MVS)
    const k = sp[0]!, w = t[0]!; if (w === k || (w.startsWith(k) && /^\d/.test(w.slice(k.length)))) return e.name;
  }
  return null;
}
/** Split a product-lines list at commas outside brackets. */
export const splitProductLines = (v: string): string[] => (v.match(/[^,(]+(?:\([^)]*\))?/g) ?? []).map((x) => x.trim()).filter(Boolean);

/** D-0076: the vault's own copy of the table. A person edits it in Obsidian; the importer reads it from the vault each run. */
export const CATEGORY_RULES_PATH = "99_System/06_Config/BOM Categories.md";
export function renderCategoryRules(rules: CategoryRule[] = DEFAULT_CATEGORY_RULES, productLines: string[] = DEFAULT_PRODUCT_LINES): string {
  const head = (r: CategoryRule): string => `${r.category}${r.type ? (r.category ? " " : "") + "[" + r.type + "]" : ""}`;
  return [
    "# BOM categories", "",
    "The importer files each BOM part by its type and writes its subtype as `bomCategory` and its type as `bomType` (D-0208): `BOM/Parts/<Part|Assembly>/<type>`. A BOM file's `Type` and `Subtype` (or `category`) columns decide first; a subtype below gives its type. A part the file does not classify is placed by the words of its description.",
    "Edit this list to change how parts are sorted. A note already in the vault keeps its folder; the BOM update scan offers its new `bomCategory`.", "",
    "One subtype per line, written `- Subtype [Type]: WORD ^WORD`. The type is the folder name. A line `- [Type]: WORD` places only the type, for a part no subtype word places.",
    "A word written `^WORD` counts only as the first word of the description; the first word decides first, then the word nearest the start (a description starts with what the part is). When two lines share a word, the higher one wins.",
    "Words are whole words of letters and digits, upper or lower case. A part no line matches is `Uncategorized`.",
    "A line `- Subtype also: Name, Name` makes those names the same subtype: a BOM file that names one of them is filed under it (older category names such as Cable ASM or Crimp are listed this way).",
    "The line `- Product lines: Name, Name` lists the product lines; other spellings go in brackets, as in `Powerstation (PWR STN, POWER STATION)`. Only an assembly whose description starts with one of them (after SYS, SYSTEM, ASSY or ASSEMBLY; a model number may follow, as in DVS150) is a Product, filed under `BOM/Parts/Product/<line>`. A top assembly that is no product goes in `BOM/Parts/Assembly` itself.", "",
    `- Product lines: ${productLines.join(", ")}`, "",
    ...rules.flatMap((r) => [`- ${head(r)}: ${r.words.join(" ")}`.replace(/ $/, ""), ...(r.also?.length ? [`- ${r.category} also: ${r.also.join(", ")}`] : [])]), "",
  ].join("\n");
}
/** The rules in a vault's category file, or null with the reason when the file is not usable. Never partial: one bad line and the defaults are used, so a typo cannot silently move parts. */
export function parseCategoryRules(text: string): { rules: CategoryRule[] | null; problems: string[]; productLines?: string[] } {
  const rules: CategoryRule[] = [], problems: string[] = []; let productLines: string[] | undefined;
  text.replace(/\r\n/g, "\n").split("\n").forEach((line, i) => {
    const m = /^- (.+?):(?: (.*))?$/.exec(line.replace(/\s+$/, "")); if (!m) return;
    const body = m[2] ?? "";
    if (/^product lines$/i.test(m[1]!.trim())) {   // D-0206, D-0208
      const names = splitProductLines(body);
      if (!names.length || names.some((n) => !/^[A-Za-z][A-Za-z0-9]+(?:\s*\([A-Za-z0-9 ,-]+\))?$/.test(n))) problems.push(`line ${i + 1}: "${body}" is not a list of product line names (letters and digits, other spellings in brackets)`); else productLines = names;
      return;
    }
    const also = /^(.+) also$/.exec(m[1]!.trim());
    if (also) {   // D-0144: other names for a category
      const target = rules.find((r) => r.category === also[1]!.trim()), names = body.split(",").map((x) => x.trim()).filter(Boolean);
      if (!target) problems.push(`line ${i + 1}: "${also[1]}" is not a category above this line`); else if (!names.length || names.some((n) => /[\\/:*?"<>|]/.test(n))) problems.push(`line ${i + 1}: "${body}" is not a list of names`); else target.also = [...(target.also ?? []), ...names];
      return;
    }
    const tm = /^(.*?)\s*\[([^\]]+)\]$/.exec(m[1]!.trim()), category = (tm ? tm[1]! : m[1]!).trim(), type = tm ? tm[2]!.trim() : undefined;
    const words = (body.toUpperCase().match(/\^?[A-Z0-9]+/g) ?? []), bad = words.filter((w) => !/^\^?[A-Z][A-Z0-9]+$/.test(w));
    if (/[\\/:*?"<>|]/.test(category) || /^\.+$/.test(category) || (type !== undefined && (/[\\/:*?"<>|]/.test(type) || !type))) problems.push(`line ${i + 1}: "${m[1]!.trim()}" cannot be a folder name`);
    else if (category === NO_CATEGORY) problems.push(`line ${i + 1}: "${NO_CATEGORY}" is what no match gets; it cannot have words`);
    else if (!category && !type) problems.push(`line ${i + 1}: no subtype or type`);
    else if (!words.length && !type) problems.push(`line ${i + 1}: "${category}" has no words`);
    else if (!words.length && !category) problems.push(`line ${i + 1}: "[${type}]" has no words`);
    else if (bad.length) problems.push(`line ${i + 1}: a word must start with a letter and have two or more characters (${bad.join(", ")})`);
    else rules.push({ category, words, ...(type ? { type } : {}) });
  });
  if (!rules.length && !problems.length) problems.push("no rule lines found");
  return { rules: problems.length ? null : rules, problems, ...(productLines && !problems.length ? { productLines } : {}) };
}

/** D-0180: conservative first-pass classification. Keep the old fine-grained
 * BOM category as source context; an unfamiliar label is Review, not General.
 * Make/buy is not evidence of specification vs revision control. */
export function bomMasterClassification(level: BomLevel, category: string): Array<[string,string]> {
  const objectType = LEVEL_FOLDER[level];
  const key = category.trim().toLowerCase();
  const groups: Record<string, string[]> = {
    Electronics: ["electronics", "pcba", "pcb", "igbt", "capacitor", "sensor", "display", "firmware"],
    Electrical: ["electrical", "transformer", "inductor", "magnetics", "bus bar", "fuse", "fuse holder", "switch", "contactor", "power supply"],
    Interconnects: ["interconnects", "terminal block", "cable asm", "cable mgmt", "wire", "connector", "lug", "crimp"],
    Mechanical: ["mechanical", "me part", "bracket", "panel", "lid", "door", "gasket", "fitting", "bushing"],
    Hardware: ["hardware", "nut", "washer", "bolt", "stud", "spacer", "rivet", "screw"],
    Thermal: ["thermal", "fan", "heatsink"],
    Materials: ["materials", "adhesive", "tubing", "packaging"],
    Identification: ["identification", "label"],
  };
  const partCategory = level === "product"
    ? new Map([["charger","Charger"],["bmid","BMID"],["kit","Kit"],["posiguard","BMID"],["procore","Charger"]]).get(key) ?? "Review"
    : Object.keys(groups).find(g => groups[g]!.includes(key)) ?? "Review";
  return [["objectType",objectType],["partCategory",partCategory],["controlMethod","review"]];
}
