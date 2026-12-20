/* GOV-035, D-0201: in a vault kept in a synchronized folder (SharePoint vault, GOV-032), crash-recovery
 * logs are kept on each PC, never in the vault. The folder returned stands in for the vault root of the
 * shared evidence store: it holds `_ops/Transactions/<id>/...`, so the store and its checks are unchanged.
 * Windows: %LOCALAPPDATA%/MDSE/<vault uid>/logs; macOS: ~/Library/Application Support/MDSE/<vault uid>/logs;
 * elsewhere: $XDG_DATA_HOME (or ~/.local/share)/MDSE/<vault uid>/logs. Git and unspecified vaults: null. */
export const LOCAL_LOG_TX = "_ops/Transactions";
type LlFs = { mkdirSync(p: string, o: { recursive: boolean; mode?: number }): unknown; realpathSync(p: string): string; existsSync(p: string): boolean; readFileSync(p: string): Uint8Array };
type LlPath = { join(...p: string[]): string };
export function localLogsMode(marker: string | null): "sharepoint" | "vault" {
  return /^collaboration:\s*["']?sharepoint["']?\s*$/m.test(marker ?? "") ? "sharepoint" : "vault";
}
export function localLogBase(path: LlPath, home: string, env: Record<string, string | undefined>, platform: string): string {
  if (platform === "win32") return env.LOCALAPPDATA || path.join(home, "AppData", "Local");
  if (platform === "darwin") return path.join(home, "Library", "Application Support");
  return env.XDG_DATA_HOME || path.join(home, ".local", "share");
}
/** The local pseudo-root for this vault's logs, created if missing; null when the vault keeps logs itself. */
export function localTransactionRoot(fs: LlFs, path: LlPath, home: string, env: Record<string, string | undefined>, platform: string, marker: string | null): string | null {
  if (localLogsMode(marker) !== "sharepoint") return null;
  const uid = /^vault_uid:\s*["']?([A-Za-z0-9_-]{6,80})["']?\s*$/m.exec(marker ?? "")?.[1];
  if (!uid || uid === "UNINITIALIZED") throw Error("This SharePoint vault has no vault_uid in .vault.yaml, so its local logs cannot be placed; nothing was written");
  const dir = path.join(localLogBase(path, home, env, platform), "MDSE", uid, "logs");
  fs.mkdirSync(path.join(dir, "_ops", "Transactions"), { recursive: true, mode: 0o700 });
  return fs.realpathSync(dir);
}
/** Reads a log file from the local pseudo-root for log paths, otherwise from the vault reader. */
export function readWithLocalLogs<T>(fs: LlFs, path: LlPath, local: string | null, rel: string, vaultRead: (rel: string) => Promise<T>, fromBytes: (b: Uint8Array) => T): Promise<T | null> | Promise<T> {
  if (!local || !(rel === LOCAL_LOG_TX || rel.startsWith(LOCAL_LOG_TX + "/"))) return vaultRead(rel);
  if (rel.split("/").some((p) => !p || p === "." || p === "..")) throw Error("Unsafe log path");
  const p = path.join(local, ...rel.split("/"));
  return Promise.resolve(fs.existsSync(p) ? fromBytes(new Uint8Array(fs.readFileSync(p))) : null);
}
type LlWriteFs = LlFs & { openSync(p: string, f: string, m?: number): number; writeSync(fd: number, b: Uint8Array): number; closeSync(fd: number): void };
const LL_FILE = /^_ops\/Transactions\/TX-\d+-[a-f0-9]{16}(?:[a-f0-9]{16})?\/(prepared\.json|receipt\.json|review\.json|resolution\.json|before\.db|after\.bin)$/;
/** Creates one log file under the local pseudo-root: exclusive create, then read back. Same protection as
 * logs written into a vault without Git today (readback, no directory sync, which Windows does not offer to Node). */
export function localLogCreate(fs: LlWriteFs, path: LlPath & { dirname(p: string): string }, local: string, rel: string, bytes: Uint8Array): void {
  if (!LL_FILE.test(rel) || bytes.length > 64 * 1024 * 1024) throw Error("Invalid local log destination or size: " + rel);
  const p = path.join(local, ...rel.split("/"));
  fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 });
  const fd = fs.openSync(p, "wx", 0o600);
  try { let off = 0; while (off < bytes.length) off += fs.writeSync(fd, bytes.subarray(off)); } finally { fs.closeSync(fd); }
  const back = new Uint8Array(fs.readFileSync(p));
  if (back.length !== bytes.length || !back.every((v, i) => v === bytes[i])) throw Error("Local log readback failed: " + rel);
}
