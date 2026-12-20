/* The local operational database shared by the MDSE tools (D-0170). SQLite compiled to WebAssembly (sql.js 1.17.0,
 * vendored in tools/core/vendor/sqljs), one file per tool per user, never committed and never shared.
 *
 * The vault stays the record (D-0003, D-0169): every table a tool declares `derived` is rebuilt from vault files and can
 * be thrown away; only the tables it declares `kept` (local drafts and similar) hold anything the vault does not. A
 * changed schema version keeps the `kept` rows whose columns still exist and recreates everything else.
 *
 * No UI, no file access: the host gives this module the sql.js engine and the file's bytes, and writes back what
 * `export()` returns. Portable SQL only (TEXT, INTEGER, REAL), so the same tables can move to a server later. */

/** The part of the sql.js API this module uses. */
export interface SqlStatement { run(params?: SqlValue[]): unknown; free(): unknown }
export interface SqlDatabase {
  run(sql: string, params?: SqlValue[]): unknown;
  prepare?(sql: string): SqlStatement;
  exec(sql: string, params?: SqlValue[]): Array<{ columns: string[]; values: SqlValue[][] }>;
  export(): Uint8Array;
  close(): void;
}
export type SqlValue = string | number | null | Uint8Array;
export interface SqlStatic { Database: new (data?: Uint8Array | ArrayLike<number> | null) => SqlDatabase }

export interface DbTable { name: string; columns: string[]; /** column definitions after the names, e.g. "PRIMARY KEY (guid, key)" */ constraints?: string[]; kept?: boolean }
export interface DbSchema { name: string; version: number; tables: DbTable[]; indexes?: string[] }

const colName = (c: string): string => c.trim().split(/\s+/)[0]!;

export class MdseDb {
  private db: SqlDatabase;
  private SQL: SqlStatic;
  readonly schema: DbSchema;
  /** prepared INSERT OR REPLACE statements, reused by put(); freed before export and close (sql.js frees them on export) */
  private stmts = new Map<string, SqlStatement>();
  /** ADP-004: a counter raised by every change; `dirty` means the last generation written to disk is older */
  generation = 0;
  private savedGeneration = 0;
  get dirty(): boolean { return this.generation !== this.savedGeneration; }
  /** The host wrote the bytes it exported at generation `gen`: only then is that generation saved. */
  markSaved(gen: number): void { if (gen > this.savedGeneration) this.savedGeneration = gen; }
  private touch(): void { this.generation++; }
  /** what happened when the file was opened: new, opened, migrated (kept rows carried over), or reset (unreadable file) */
  readonly opened: "new" | "opened" | "migrated" | "reset";

  constructor(SQL: SqlStatic, schema: DbSchema, bytes?: Uint8Array | null, protectKept = false) {
    this.SQL = SQL; this.schema = schema;
    let db: SqlDatabase | null = null, opened: MdseDb["opened"] = "new";
    if (bytes !== null && bytes !== undefined && (bytes.length || protectKept)) {
      try {
        if(!bytes.length)throw Error("Empty database");
        db = new SQL.Database(bytes); db.exec("SELECT count(*) FROM sqlite_master");
        if(protectKept){
          const check=db.exec("PRAGMA integrity_check");
          if(check.length!==1||check[0]?.values.length!==1||check[0]?.values[0]?.[0]!=="ok")throw Error("Database integrity check failed");
        }
        opened = "opened";
      }
      catch(e) {
        db?.close();db=null;
        if(protectKept)throw Error("Local database held; original bytes preserved: "+(e instanceof Error?e.message:String(e)));
        opened = "reset";
      }
    }
    if (db && opened === "opened") {
      const v = MdseDb.metaOf(db, "schema_version"), n = MdseDb.metaOf(db, "schema_name");
      if(protectKept){
        try{
          if(n!==schema.name||v!==String(schema.version))throw Error("Schema identity/version mismatch; explicit migration review required");
          for(const t of schema.tables.filter(t=>t.kept)){
            const columns=db.exec("PRAGMA table_info("+t.name+")")[0]?.values.map(r=>r[1])??[];
            if(JSON.stringify(columns)!==JSON.stringify(t.columns.map(colName)))throw Error("Kept table schema mismatch: "+t.name);
            db.exec("SELECT * FROM "+t.name);
          }
        }catch(e){db.close();throw Error("Local database held; original bytes preserved: "+(e instanceof Error?e.message:String(e)));}
      }else if (n !== schema.name || Number(v) !== schema.version) { db = this.migrate(db); opened = "migrated"; }
    }
    if (!db) { db = new SQL.Database(); this.create(db); this.touch(); }
    this.db = db;
    this.opened = opened;
  }

  private static metaOf(db: SqlDatabase, key: string): string | null {
    try { const r = db.exec("SELECT value FROM meta WHERE key = ?", [key]); return (r[0]?.values[0]?.[0] as string | undefined) ?? null; }
    catch { return null; }
  }
  private create(db: SqlDatabase): void {
    db.run("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)");
    for (const t of this.schema.tables) db.run(`CREATE TABLE IF NOT EXISTS ${t.name} (${[...t.columns, ...(t.constraints ?? [])].join(", ")})`);
    for (const i of this.schema.indexes ?? []) db.run(i);
    db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_name', ?), ('schema_version', ?)", [this.schema.name, String(this.schema.version)]);
  }
  /** New file with the current schema; rows of `kept` tables are copied for the columns both versions have. */
  private migrate(old: SqlDatabase): SqlDatabase {
    const fresh = new this.SQL.Database(); this.create(fresh);
    for (const t of this.schema.tables.filter((x) => x.kept)) {
      let r: Array<{ columns: string[]; values: SqlValue[][] }>;
      try { r = old.exec(`SELECT * FROM ${t.name}`); } catch { continue; }
      if (!r[0]) continue;
      const want = t.columns.map(colName), cols = r[0].columns.filter((c) => want.includes(c));
      if (!cols.length) continue;
      const idx = cols.map((c) => r[0]!.columns.indexOf(c));
      for (const row of r[0].values) fresh.run(`INSERT OR REPLACE INTO ${t.name} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, idx.map((i) => row[i] ?? null));
    }
    old.close(); this.touch();
    return fresh;
  }

  /** Rows as objects. */
  all<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T[] {
    const r = this.db.exec(sql, params); if (!r[0]) return [];
    const { columns, values } = r[0];
    return values.map((v) => Object.fromEntries(columns.map((c, i) => [c, v[i] ?? null])) as T);
  }
  one<T = Record<string, SqlValue>>(sql: string, params: SqlValue[] = []): T | null { return this.all<T>(sql, params)[0] ?? null; }
  run(sql: string, params: SqlValue[] = []): void { this.db.run(sql, params); this.touch(); }
  /** Insert or replace one row from an object whose keys are column names. */
  put(table: string, row: Record<string, SqlValue | undefined>): void {
    const keys = Object.keys(row).filter((k) => row[k] !== undefined);
    const sql = `INSERT OR REPLACE INTO ${table} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`, params = keys.map((k) => row[k] as SqlValue);
    let st = this.stmts.get(sql);
    if (!st && this.db.prepare) { st = this.db.prepare(sql); this.stmts.set(sql, st); }
    if (st) st.run(params); else this.db.run(sql, params);
    this.touch();
  }
  /** All-or-nothing. */
  tx<T>(fn: () => T): T {
    this.db.run("BEGIN");
    try { const r = fn(); this.db.run("COMMIT"); this.touch(); return r; }
    catch (e) { this.db.run("ROLLBACK"); throw e; }
  }
  /** Canonical kept-row content, independent of rebuildable index changes.
   * Current kept schemas contain scalar fields only. No automatic migration. */
  keptState(): string {
    return JSON.stringify(this.schema.tables.filter(t=>t.kept).map(t=>[t.name,this.all("SELECT * FROM "+t.name).map(r=>JSON.stringify(t.columns.map(c=>r[colName(c)]??null))).sort()]));
  }
  /** Empty every derived table (before a rebuild from the vault). */
  clearDerived(): void { for (const t of this.schema.tables.filter((x) => !x.kept)) this.db.run(`DELETE FROM ${t.name}`); this.touch(); }
  setMeta(key: string, value: string): void { this.put("meta", { key, value }); }
  meta(key: string): string | null { return MdseDb.metaOf(this.db, key); }
  /** The file's bytes, to be written by the host. Does not clear `dirty`: call `markSaved` with the generation read
   * before exporting once the write succeeded, or use `saveDbFile`. */
  export(): Uint8Array { this.freeStatements(); return this.db.export(); }
  close(): void { this.freeStatements(); this.db.close(); }
  private freeStatements(): void { for (const s of this.stmts.values()) { try { s.free(); } catch { /* already freed */ } } this.stmts.clear(); }
}

/** Write the database through the host, one save at a time per database (ADP-004). A failed write leaves the database
 * dirty so the next save retries; a change made while a save runs is saved by the next call. Returns false when there
 * was nothing to save. */
const SAVING = new WeakMap<MdseDb, Promise<unknown>>();
export function saveDbFile(db: MdseDb, write: (bytes: Uint8Array) => Promise<void>): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    if (!db.dirty) return false;
    const gen = db.generation, bytes = db.export();
    await write(bytes);
    db.markSaved(gen);
    return true;
  };
  const prev = SAVING.get(db) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(run);
  SAVING.set(db, next);
  return next;
}

/** Decode base64 (the WebAssembly binary is embedded in the plugin as text). */
export function base64Bytes(b64: string): Uint8Array {
  const bin = atob(b64); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
