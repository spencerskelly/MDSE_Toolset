/* D-0209 (MOD-194, MOD-197): the vault schema version and the ordered migration steps between versions.
 * A minor bump is additive; a major bump changes a meaning and needs a step that rewrites notes.
 * Every bump adds an entry here, even one that changes nothing, so any older vault or exchange
 * package can be carried forward one step at a time. Steps change structure only, never engineering values. */
export const CURRENT_VAULT_SCHEMA = "mdse-vault/0.1";

export interface VaultMigrationNote { path?: string; properties?: Record<string, unknown>; [k: string]: unknown }
export interface VaultMigration {
  from: string; to: string; decision: string; describe: string;
  /** rewrites one Markdown file of the vault (path and text); return it unchanged when it does not apply */
  file?: (path: string, text: string) => { path: string; text: string };
  /** rewrites one note of an exchange package (notes.jsonl line) */
  note?: (n: VaultMigrationNote) => VaultMigrationNote;
}

/** Ordered: each step's `to` is the next step's `from`. Empty while the schema is 0.1. */
export const VAULT_MIGRATIONS: VaultMigration[] = [];

export function vaultSchemaParts(s: unknown): { major: number; minor: number } | null {
  const m = typeof s === "string" ? /^mdse-vault\/(\d+)\.(\d+)$/.exec(s.trim()) : null;
  return m ? { major: Number(m[1]), minor: Number(m[2]) } : null;
}
export function compareVaultSchema(a: string, b: string): number {
  const x = vaultSchemaParts(a), y = vaultSchemaParts(b);
  if (!x || !y) throw Error(`Unknown vault schema: ${!x ? a : b}`);
  return x.major - y.major || x.minor - y.minor;
}
/** The steps that carry `from` up to `to`. Throws for a newer or unknown schema, or a gap in the registry. */
export function vaultMigrationPath(from: string, to: string = CURRENT_VAULT_SCHEMA, steps: VaultMigration[] = VAULT_MIGRATIONS): VaultMigration[] {
  const c = compareVaultSchema(from, to);
  if (c > 0) throw Error(`This data uses schema ${from}, newer than this toolset's ${to}. Update the toolset first.`);
  const out: VaultMigration[] = [];
  let at = from;
  while (at !== to) {
    const next = steps.find((s) => s.from === at);
    if (!next) throw Error(`No migration step from ${at} toward ${to}.`);
    out.push(next); at = next.to;
    if (out.length > steps.length) throw Error("Migration registry has a loop.");
  }
  return out;
}
/** The schema a vault declares in `.vault.yaml`; null when the marker has none. */
export function vaultSchemaOf(marker: string | null): string | null {
  const m = marker ? /^schema:\s*"?(mdse-vault\/\d+\.\d+)"?\s*$/m.exec(marker) : null;
  return m ? m[1]! : null;
}
