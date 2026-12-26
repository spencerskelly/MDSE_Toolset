/* Company terms (D-0174). The public repository holds no real company data, so the names a tool must match in a
 * company's own sources are not in it: the EA profile and stereotype names of the company's model, and the words that
 * name its product families. Each vault keeps them in `99_System/06_Config/Company Terms.md`; the repository ships
 * fake defaults. The importer matches through these terms and writes the source's own names into the notes, unchanged. */

export const COMPANY_TERMS_PATH = "99_System/06_Config/Company Terms.md";

export interface CompanyTerms {
  /** governed name in the schemas -> the names the company's EA model uses for it */
  profiles: Map<string, string[]>;
  stereotypes: Map<string, string[]>;
  chargerWords: string[]; chargerPrefixes: string[]; bmidWords: string[];
}
const ctParseList = (v: string): string[] => v.split(",").map((x) => x.trim()).filter(Boolean);

/** Fake defaults: what the repository's tests and a vault without the note use. */
export const DEFAULT_COMPANY_TERMS_TEXT = `# Company terms

The names this company's own sources use, so the importer can match them. The repository ships made-up values; replace them with the company's real names in this vault (D-0174). A line is \`- <governed name>: <name>, <name>\`. Lines that do not match are reported and ignored.

## EA profiles

The schemas name the company's EA profile \`Company Profile\` (for example the tag \`Company Profile::Allocation\`). List the profile names the EA model uses.

- Company Profile: Example Company Profile

## EA stereotypes

- Company Requirement: Example Requirement

## Product families

A sold top-level part is a Charger, BMID or Kit by the words in its description (salesRole). Prefixes match a word that starts with the letters and then a digit (DQD27).

- Charger words: ALPHACORE, AXC, GSE, DFT, DKA, DLB, DNC, DQD, DVE
- Charger prefixes: DKA, DLB, DNC, DQD, DVE
- BMID words: BMID, DEMOWATCH
`;

export function parseCompanyTerms(text: string): { terms: CompanyTerms; problems: string[] } {
  const terms: CompanyTerms = { profiles: new Map(), stereotypes: new Map(), chargerWords: [], chargerPrefixes: [], bmidWords: [] }, problems: string[] = [];
  let section = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(), h = /^##\s+(.*)$/.exec(line);
    if (h) { section = h[1]!.toLowerCase(); continue; }
    const m = /^-\s+([^:]+):\s*(.*)$/.exec(line); if (!m) continue;
    const key = m[1]!.trim(), vals = ctParseList(m[2]!);
    if (section.startsWith("ea profile")) terms.profiles.set(key, vals);
    else if (section.startsWith("ea stereotype")) terms.stereotypes.set(key, vals);
    else if (section.startsWith("product famil")) {
      const k = key.toLowerCase();
      if (k === "charger words") terms.chargerWords = vals.map((v) => v.toUpperCase());
      else if (k === "charger prefixes") terms.chargerPrefixes = vals.map((v) => v.toUpperCase());
      else if (k === "bmid words") terms.bmidWords = vals.map((v) => v.toUpperCase());
      else problems.push(`unknown product family line "${key}"`);
    } else problems.push(`line "${line}" is outside a known section`);
  }
  return { terms, problems };
}
export const DEFAULT_COMPANY_TERMS: CompanyTerms = parseCompanyTerms(DEFAULT_COMPANY_TERMS_TEXT).terms;

/** The terms from the vault's note, else the defaults (`fromVault` false). */
export function companyTermsOf(files: Iterable<[string, string]> | null | undefined): { terms: CompanyTerms; fromVault: boolean; problems: string[] } {
  for (const [p, t] of files ?? []) if (p === COMPANY_TERMS_PATH) { const r = parseCompanyTerms(t); return { terms: r.terms, fromVault: true, problems: r.problems }; }
  return { terms: DEFAULT_COMPANY_TERMS, fromVault: false, problems: [] };
}

const ctLookup = (m: Map<string, string[]>, name: string): string | null => {
  const n = name.trim().toLowerCase();
  for (const [governed, real] of m) if (governed.toLowerCase() === n || real.some((r) => r.toLowerCase() === n)) return governed;
  return null;
};
/** An EA tag as the schemas name it: `<company profile>::Name` becomes `<governed profile>::Name`. Other tags are unchanged. */
export function governedTag(tag: string, t: CompanyTerms): string {
  const i = tag.indexOf("::"); if (i < 0) return tag;
  const g = ctLookup(t.profiles, tag.slice(0, i)); return g ? g + tag.slice(i) : tag;
}
/** An EA stereotype as the schemas name it. */
export function governedStereotype(stereotype: string, t: CompanyTerms): string {
  if (!stereotype) return stereotype;
  return ctLookup(t.stereotypes, stereotype) ?? stereotype;
}
