/* MDSE v2 importer core. Pure functions, no DOM, no network, no dependencies.
 * Inlined into mdse_v2_importer.html by build_importer_html.mjs and unit-tested under node.
 * The note rules mirror testing/oracles/mdse_note_format.py (ADR-V2-06); CI cross-checks the two. */
const MDSE = (() => {
  const SYSML_HEADING = "## SysML v2", SOURCE_HEADING = "## Source: EA";
  const SYSML_HINT = "> **Authoritative SysML v2 text.** Write your notes above this section. " +
    "Change the model through Workbench, or edit this block and re-run the parser check.";
  const UID = /^\d{17}[a-z-]{13}$/, ID = /^([A-Z]+)-(\d{5})$/;
  const FIXTURE_ID_MIN = 99000;
  const PROPERTY_ORDER = ["type", "subtype", "id", "uid", "status", "eaType", "tags"];
  const FENCE_OPEN = /^```sysml[ \t]*$/;
  const COMMENT_ONLY = /^\s*(<!--[\s\S]*?-->\s*)*$/;
  // Keys the importer owns on rerun. Everything else in frontmatter belongs to people.
  const EA_OWNED_KEYS = ["subtype", "eaType", "sourceRole", "primarySymbol"];

  const scalar = (raw) => { raw = raw.trim(); if (raw.length >= 2 && raw[0] === raw[raw.length - 1] && "\"'".includes(raw[0])) raw = raw.slice(1, -1); return raw; };

  function parse(text) {
    const norm = text.replace(/\r\n/g, "\n");
    if (!norm.startsWith("---\n")) throw new Error("MISSING_FRONTMATTER");
    let end = norm.indexOf("\n---\n", 3);
    const tailEnd = norm.length;
    if (end === -1) {
      const t = norm.replace(/\n+$/, "");
      if (t.endsWith("\n---")) end = t.lastIndexOf("\n---"); else throw new Error("MISSING_FRONTMATTER");
    }
    const keys = [], meta = {};
    for (const line of norm.slice(4, end).split("\n")) {
      const m = /^([A-Za-z][\w-]*):(.*)$/.exec(line);
      if (m) { keys.push(m[1]); meta[m[1]] = scalar(m[2]); }
    }
    const fmEnd = Math.min(end + 5, tailEnd);
    const h2 = []; let inFence = false, pos = 0;
    for (const line of norm.split("\n")) {
      if (line.trimStart().startsWith("```")) inFence = !inFence;
      else if (!inFence && line.startsWith("## ") && pos >= fmEnd) h2.push([pos, line.trimEnd()]);
      pos += line.length + 1;
    }
    return { text: norm, keys, meta, fmEnd, h2, fmBlockEnd: end };
  }
  const sectionOffsets = (n, heading) => n.h2.map(([off, h], i) => [i, off, h]).filter((x) => x[2] === heading).map((x) => [x[0], x[1]]);
  function sectionText(n, heading) {
    const hits = sectionOffsets(n, heading); if (!hits.length) return null;
    const [i, off] = hits[0]; const stop = i + 1 < n.h2.length ? n.h2[i + 1][0] : n.text.length;
    return n.text.slice(off, stop);
  }
  function fences(section) {
    const out = [], lines = section.split("\n"); let i = 0;
    while (i < lines.length) {
      if (FENCE_OPEN.test(lines[i])) {
        let j = i + 1; while (j < lines.length && lines[j].trimEnd() !== "```") j++;
        const body = lines.slice(i + 1, j).join("\n") + "\n";
        let k = j + 1; while (k < lines.length && !FENCE_OPEN.test(lines[k])) k++;
        out.push([body, lines.slice(j + 1, k).join("\n")]);
        i = Math.max(k, j + 1);
      } else i++;
    }
    return out;
  }
  /* Identity has two layers: the immutable UID and a human identifier derived
   * from authoritative record kind. A legacy sequence ID is retained while
   * existing references and the vault schema are migrated. A PN on an EA
   * definition, or on a document, is not sufficient to make it a physical part. */
  // Canonical storage token, not an additional allocated identifier. UTF-8
  // percent encoding escapes every delimiter; canonical spelling is mandatory.
  // The PN/CL1 business strings are never case-folded or numerically coerced.
  const identityComponent = s => typeof s === "string" && !!s &&
    !/[\x00-\x1f\x7f\ufffd]/.test(s);
  const encodeComponent = s => encodeURIComponent(s).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  function partStorageId(pn, revision = "") {
    if (!identityComponent(pn) || (revision !== "" && !identityComponent(revision))) throw Error("Invalid PN/CL1 identity component");
    return "PN:" + encodeComponent(pn) + (revision === "" ? "" : "@" + encodeComponent(revision));
  }
  function decodePartStorageId(id) {
    if (typeof id !== "string" || !id.startsWith("PN:")) return null;
    const parts = id.slice(3).split("@");
    if (parts.length > 2 || parts.some(s => !s)) return null;
    try {
      const partNumber = decodeURIComponent(parts[0]), revision = parts.length === 2 ? decodeURIComponent(parts[1]) : "";
      return partStorageId(partNumber, revision) === id ? {partNumber,revision} : null;
    } catch { return null; }
  }
  function partNativePackage(uid) {
    if (!UID.test(uid)) throw Error("Invalid UID for native package");
    return "PART_" + uid.replace(/-/g,"_");
  }
  function noteIdentity(text) {
    let n; try { n = parse(text); } catch { return null; }
    const m = n.meta;
    if (!m.id || !m.uid) return null;
    const modelId = m.id, uid = m.uid;

    // BOM stores PN as a quoted string, including leading zeros and spaces.
    // Use the exact decoded scalar, not the filename or a sanitized SysML symbol.
    const scalarOf = (key) => {
      const line = n.text.slice(4, n.fmBlockEnd).split("\n").find(l => l.startsWith(key + ":"));
      const raw = line?.slice(key.length + 1).trim() ?? "";
      if (raw.startsWith('"')) { try { const value = JSON.parse(raw); if (typeof value === "string") return value; } catch { /* legacy scalar fallback */ } }
      return m[key] ?? "";
    };
    const source = sectionText(n, SOURCE_HEADING) ?? "";
    const legacyMaster = /^- BOM Part Number: (.+)$/m.exec(source)?.[1]?.trim() ?? "";
    const legacyRevision = /^- BOM revision of: (.+)$/m.exec(source)?.[1]?.trim() ?? "";
    const legacyPn = legacyMaster || legacyRevision, legacyCl1 = legacyRevision ? (/^- CL1: (.+)$/m.exec(source)?.[1]?.trim() ?? "") : "";
    // Legacy approved Workbench merges may retain the BOM survivor but
    // change its EA type/subtype. Require its actual BOM source witness,
    // import stamp AND merge trace; a coincidental EA PN is insufficient.
    const legacyMerged = m.type === "Object" && m.abstract !== "true" && !!legacyPn &&
      (m.eaType !== "BOM" || m.subtype !== "part") && /^[a-f0-9]{16}$/.test(m.importHash ?? "") &&
      /^- BOM source: .+ \(SHA-256 [a-f0-9]{64}\)$/m.test(source) && sectionOffsets(n,"## Former ids").length===1;
    const isBomPart = m.type === "Object" && m.abstract !== "true" &&
      (m.subtype === "part" && m.eaType === "BOM" || legacyMerged);
    const pn = isBomPart ? scalarOf("partNumber") || legacyPn : "";
    // Older one-note BOM masters had a current-revision property; that
    // property does not make the master a separate revision definition.
    const revField = scalarOf("revision"), cl1Field = scalarOf("cl1");
    let legacyLabels = [];
    const observed = /^- Revisions in the BOM under this CL1: (.+)$/m.exec(source)?.[1];
    if (observed) try { legacyLabels = JSON.parse("[" + observed + "]"); } catch {}
    const legacyJoinedRevision = !!legacyRevision && !!legacyCl1 && !!revField && revField !== legacyCl1 && legacyLabels.includes(revField) && !cl1Field;
    const revision = isBomPart && !legacyMaster ? (legacyJoinedRevision ? legacyCl1 : revField || cl1Field || legacyCl1) : "", physical = isBomPart && !!pn;
    let canonicalId = null;
    if (physical) try { canonicalId = partStorageId(pn, revision); } catch { /* invalid business key */ }
    const partEncoded = modelId.startsWith("PN:");
    const kind = physical ? (revision ? "part-revision" : "part") : "model";
    const identifier = physical ? (revision ? pn + " " + revision : pn) : modelId;
    const key = JSON.stringify(physical ? [kind, pn, ...(revision ? [revision] : [])] : [kind, modelId]);
    return { uid, modelId, identifier, key, kind, partNumber: pn, revision, canonicalId, legacyJoinedRevision, legacyMerged, primarySymbol: m.primarySymbol || "",
      ambiguous: ["id","uid","type","subtype","eaType","abstract","partNumber","revision","cl1","primarySymbol"].some(k => n.keys.filter(x => x === k).length > 1) ||
        (physical && (!!legacyMaster && !!legacyRevision || !!legacyPn && legacyPn !== pn || !!legacyCl1 && legacyCl1 !== revision ||
          !!revField && !!cl1Field && revField !== cl1Field || canonicalId === null)) ||
        (partEncoded && (!physical || canonicalId !== modelId || legacyJoinedRevision || legacyMerged)) };
  }

  function validPhysicalStorageId(text) {
    const r = noteIdentity(text);
    return !!r && r.kind !== "model" && !r.ambiguous &&
      (/^OBJ-\d{5}$/.test(r.modelId) || r.modelId === r.canonicalId);
  }

  // A single allocator for every numbered model class. The high-water map
  // belongs to the current plan/snapshot; reserving immediately prevents
  // reuse by a later item in the same plan. Fixture IDs are a disjoint range.
  function observeNumberedId(highest, id) {
    const match = ID.exec(id);
    if (match && Number(match[2]) < FIXTURE_ID_MIN) {
      highest.set(match[1], Math.max(highest.get(match[1]) ?? 0, Number(match[2])));
    }
  }
  function reserveNextNumberedId(highest, prefix) {
    if (!/^[A-Z]+$/.test(prefix)) throw Error("INVALID_ID_PREFIX " + prefix);
    const previous = highest.get(prefix) ?? 0;
    if (!Number.isInteger(previous) || previous < 0 || previous + 1 >= FIXTURE_ID_MIN) {
      throw Error("ID_RANGE_EXHAUSTED " + prefix + ": 99000 to 99999 is reserved for fixtures");
    }
    const next = previous + 1;
    highest.set(prefix,next);
    return prefix + "-" + String(next).padStart(5,"0");
  }

  // Read identity fields consistently in frontmatter only. Retain old numbers
  // under Former ids; never reserve a number just because it occurs in prose.
  function identityInventory(entries) {
    const highest = new Map(), uids = new Set(), records = new Map(), formerIds = new Map(), formerUids = new Map();
    const reserve = (id) => observeNumberedId(highest,id);
    for (const [path, text] of entries) {
      if (!/\.md$/i.test(path) || typeof text !== "string" || /^(?:99_System\/11_Import\/[^/]+\/Replaced\/|\.git\/|\.obsidian\/)/i.test(path)) continue;
      let n; try { n = parse(text); } catch { continue; }
      // Reserve all duplicate occurrences too: malformed inputs may not free a number.
      for (const line of n.text.slice(4, n.fmBlockEnd).split("\n")) {
        const m = /^(id|uid):[ \t]*(.*)$/.exec(line);
        if (!m) continue;
        const value = scalar(m[2]);
        if (m[1] === "id") reserve(value);
        else if (UID.test(value)) uids.add(value);
      }
      for (const off of sectionOffsets(n, "## Former ids")) {
        const end = n.h2[off[0] + 1]?.[0] ?? n.text.length;
        const section = n.text.slice(off[1], end);
        for (const m of section.matchAll(/\b([A-Z]+-\d{5})\b/g)) {
          reserve(m[1]); const paths = formerIds.get(m[1]) ?? new Set(); paths.add(path); formerIds.set(m[1], paths);
        }
        for (const m of section.matchAll(/(?<![0-9a-z-])(\d{17}[a-z-]{13})(?![0-9a-z-])/g)) {
          uids.add(m[1]); const paths=formerUids.get(m[1])??new Set(); paths.add(path); formerUids.set(m[1],paths);
        }
      }
      const identity = noteIdentity(text);
      if (identity) { records.set(path, identity); uids.add(identity.uid); }
    }
    return { highest, uids, records, formerIds, formerUids };
  }

  /* A final write gate takes the actual baseline and the whole candidate batch.
   * Same-path/same-identity updates are allowed; unrelated records, duplicate
   * candidate IDs, UID reuse at another path and formerly allocated IDs hold.
   * This is intentionally not a merger or renumberer. */
  function identityWriteClashes(existing, proposed, options = {}) {
    const snapshot = new Map(existing), base = identityInventory(snapshot);
    const active = new Map(), uidPaths = new Map(), keys = new Map(), pathByCase = new Map();
    const addPath = (map, key, p) => { const paths = map.get(key) ?? new Set(); paths.add(p); map.set(key, paths); };
    for (const [p, t] of snapshot) {
      if (!/\.md$/i.test(p) || /^99_System\//.test(p)) continue;
      addPath(pathByCase, p.normalize("NFKC").toLowerCase(), p);
      // Preserve the existing guard for partial identity metadata too.
      try {
        const {meta} = parse(t);
        if (meta.id) addPath(active,meta.id,p);
        if (meta.uid) addPath(uidPaths,meta.uid,p);
      } catch { /* ungoverned Markdown remains outside ID allocation */ }
    }
    const out = [], add = (path, reason) => out.push(path + ": " + reason);
    const register = (r, p) => {
      addPath(active, r.modelId,p); addPath(uidPaths, r.uid,p); addPath(keys, r.key,p);
    };
    for (const [p, r] of base.records) if (!/^99_System\//.test(p)) register(r, p);
    const pathClaims = new Set(), formerAtPath = new Map(), newNumbers = new Map();
    for (const [map,label] of [[base.formerIds,"id"],[base.formerUids,"uid"]]) for (const [value,paths] of map) for (const p of paths) {
      const claims=formerAtPath.get(p)??[];claims.push([label,value]);formerAtPath.set(p,claims);
    }
    for (const file of proposed) {
      const p = file.path;
      if (file.bytes || !/\.md$/i.test(p) || /^99_System\//.test(p)) continue;
      const pathKey = p.normalize("NFKC").toLowerCase();
      if (pathClaims.has(pathKey)) { add(p, "duplicate candidate path"); continue; }
      pathClaims.add(pathKey);
      if ([...(pathByCase.get(pathKey) ?? [])].some(x=>x!==p)) { add(p,"case-equivalent existing path"); continue; }
      const before = base.records.get(p), r = noteIdentity(file.content);
      if (before && !r) { add(p, "would remove existing governed identity"); continue; }
      if (!r) {
        try { const {meta} = parse(file.content); if (meta.uid || (meta.id && meta.type)) add(p,"incomplete governed identity"); } catch {}
        continue;
      }
      if (!before && snapshot.has(p)) { add(p,"existing path has no matching governed identity"); continue; }
      if (r.modelId.startsWith("PN:") && options.allowPartEncoding !== true) { add(p,"PN storage schema is qualification-only; no live write"); continue; }
      if (r.ambiguous || before?.ambiguous) { add(p, "ambiguous identity fields"); continue; }
      if (before && (before.uid !== r.uid || before.modelId !== r.modelId || before.key !== r.key)) { add(p, "a different note or identifier is already here"); continue; }
      const other = (map, key) => [...(map.get(key) ?? [])].filter(x => x !== p);
      for (const [map, key, label] of [[active, r.modelId, "id"], [uidPaths, r.uid, "uid"], [keys, r.key, "identifier"]]) {
        const hits = other(map, key);
        if (hits.length) add(p, label + " " + (label === "identifier" ? r.identifier : key) + " already belongs to " + hits.join(", "));
      }
      if (base.formerIds.has(r.modelId) && (!before || [...base.formerIds.get(r.modelId)].some(x=>x!==p))) add(p, "id " + r.modelId + " was previously allocated");
      if (base.formerUids.has(r.uid) && (!before || [...base.formerUids.get(r.uid)].some(x=>x!==p))) add(p, "uid " + r.uid + " was previously allocated");
      if (formerAtPath.has(p)) {
        const proposedInventory=identityInventory([[p,file.content]]);
        for (const [label,value] of formerAtPath.get(p)) if (!(label==="id"?proposedInventory.formerIds:proposedInventory.formerUids).has(value)) add(p,"would lose former "+label+" "+value);
      }
      if(options.consecutiveNewIds === true && !before) {
        const m=ID.exec(r.modelId);
        if(m) {
          const claims=newNumbers.get(m[1])??[];
          claims.push({path:p,id:r.modelId,number:Number(m[2])});newNumbers.set(m[1],claims);
        }
      }
      register(r, p);
    }
    for(const [prefix,claims] of newNumbers) {
      const high=new Map(base.highest);
      for(const c of claims.sort((a,b)=>a.number-b.number)) {
        let expected;
        try {expected=reserveNextNumberedId(high,prefix);}
        catch(e) {add(c.path,String(e));continue;}
        if(c.id!==expected)add(c.path,"stale or nonconsecutive allocation "+c.id+"; next available is "+expected+". Refresh and preview again.");
      }
    }
    return [...new Set(out)];
  }

  /** Undo a newly created governed numbered note without releasing the
   * identity for reuse. Non-model artifacts still use ordinary deletion. */
  function retiredNumberedIdentity(text) {
    let n;try{n=parse(text);}catch{return null;}
    const m=n.meta;
    if(!m.type||!ID.test(m.id??"")||!UID.test(m.uid??"")||n.keys.filter(k=>k==="id").length!==1||n.keys.filter(k=>k==="uid").length!==1)return null;
    const fm=n.text.slice(4,n.fmBlockEnd).split("\n");
    const keep=["type","subtype","id","uid","fixture"].flatMap(k=>fm.filter(line=>line.startsWith(k+":")));
    // Keep the governed leading key order; fixture is an ancillary key.
    const fixture=keep.find(line=>line.startsWith("fixture:"));
    return ["---",...keep.filter(line=>!line.startsWith("fixture:")),"status: Retired","tags: [retired]",...(fixture?[fixture]:[]),"---","# Retired allocation","",
      "Creation was undone. The ID and UID remain reserved; this is not an active engineering definition.",""].join(text.includes("\r\n")?"\r\n":"\n");
  }

  // Report-only, UID-bound compatibility migration inventory. Never change
  // paths, relationships, model identity, or released bytes in a scan.
  function partIdentifierInventory(entries) {
    const inventory = identityInventory(entries), byKey = new Map(), byDisplay = new Map(), byUid = new Map();
    for (const [path, r] of inventory.records) {
      for (const [map, key] of [[byKey, r.key], [byDisplay,r.identifier.normalize("NFKC").toLowerCase()], [byUid,r.uid]]) {
        const paths = map.get(key) ?? []; paths.push(path); map.set(key, paths);
      }
    }
    return [...inventory.records].filter(([, r]) => r.kind !== "model").map(([path,r]) => {
      const conflicts = [...new Set([...byKey.get(r.key), ...byDisplay.get(r.identifier.normalize("NFKC").toLowerCase()), ...byUid.get(r.uid)])].filter(p => p !== path);
      return { path, ...r, conflicts, status: r.ambiguous || conflicts.length ? "hold" : "ready-for-review", authorizesWrite: false };
    });
  }

  function qualifiedNames(sysml) {
    const src = sysml.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    const tok = /\{|\}|;|\bpackage\s+(\w+)|\b(?:\w+\s+)*?def\s+(\w+)/g;
    const stack = [], names = new Set(); let pending = null, m;
    while ((m = tok.exec(src))) {
      const t = m[0];
      if (t === "{") { stack.push(pending); pending = null; }
      else if (t === "}") { if (stack.length) stack.pop(); pending = null; }
      else if (t === ";") pending = null;
      else { const name = m[1] || m[2]; names.add([...stack.filter(Boolean), name].join("::")); pending = name; }
    }
    return names;
  }
  function extractSysml(text) {
    const sec = sectionText(parse(text), SYSML_HEADING); if (sec === null) return null;
    const f = fences(sec); return f.length === 1 ? f[0][0] : null;
  }

  function validate(text, classes) {
    let n; try { n = parse(text); } catch (e) { return [{ code: e.message, message: "note has no YAML frontmatter" }]; }
    const out = [], m = n.meta, add = (code, message) => out.push({ code, message });
    const present = PROPERTY_ORDER.filter((k) => n.keys.includes(k));
    if (JSON.stringify(n.keys.slice(0, present.length)) !== JSON.stringify(present)) add("PROPERTY_ORDER", `leading keys must be ${present}`);
    for (const req of ["type", "id", "uid", "status", "tags"]) if (!n.keys.includes(req)) add("MISSING_PROPERTY", `\`${req}\` is required`);
    const cls = classes[m.type || ""];
    if ("type" in m && !cls) add("UNKNOWN_TYPE", `type \`${m.type}\` is not a class`);
    if (cls) {
      const subs = cls.subtype || [], sub = m.subtype || "";
      if (subs.length && !subs.includes(sub)) add("BAD_SUBTYPE", `subtype \`${sub}\` not allowed for ${m.type}`);
      if (!subs.length && sub) add("BAD_SUBTYPE", `${m.type} has no subtypes but subtype is \`${sub}\``);
    }
    if ("id" in m) {
      const idm = ID.exec(m.id);
      if (!idm && !validPhysicalStorageId(text)) add("BAD_ID", `id \`${m.id}\` malformed`);
      else if (idm && cls) {
        const want = (cls.prefixBySubtype && cls.prefixBySubtype[m.subtype || ""]) || cls.prefix;
        if (idm[1] !== want) add("ID_PREFIX", `id prefix \`${idm[1]}\` is not \`${want}\``);
      }
      if (m.fixture === "true" && idm && +idm[2] < FIXTURE_ID_MIN) add("FIXTURE_ID_RANGE", "fixture ids are 99000-99999");
      if (m.fixture !== "true" && idm && +idm[2] >= FIXTURE_ID_MIN) add("FIXTURE_ID_RANGE", "ids 99000-99999 are reserved for fixtures");
    }
    if ("uid" in m && !UID.test(m.uid)) add("BAD_UID", `uid \`${m.uid}\` malformed`);
    const sysHits = sectionOffsets(n, SYSML_HEADING), srcHits = sectionOffsets(n, SOURCE_HEADING);
    if (sysHits.length > 1) add("SYSML_SECTION_COUNT", `${sysHits.length} SysML sections`);
    if (srcHits.length && sysHits.length && srcHits[0][1] > sysHits[0][1]) add("SOURCE_AFTER_SYSML", "Source: EA must precede SysML v2");
    let block = null;
    if (sysHits.length) {
      if (sysHits[0][0] !== n.h2.length - 1) add("SYSML_NOT_LAST", `SysML v2 must be last; found \`${n.h2[n.h2.length - 1][1]}\` after it`);
      const f = fences(sectionText(n, SYSML_HEADING));
      if (f.length !== 1) add("SYSML_FENCE_COUNT", `expected one sysml block; found ${f.length}`);
      else { block = f[0][0]; if (!COMMENT_ONLY.test(f[0][1])) add("SYSML_TRAILING_CONTENT", "text after the sysml block"); }
    }
    const upto = sysHits.length ? sysHits[0][1] : n.text.length;
    const stray = fences(n.text.slice(n.fmEnd, upto)).length;
    if (stray) add("SYSML_OUTSIDE_FOOTER", `${stray} sysml block(s) above the SysML section`);
    const role = m.sourceRole, symbol = m.primarySymbol;
    if (role !== undefined && role !== "authoritative-model") add("BAD_SOURCE_ROLE", `sourceRole \`${role}\``);
    if ((role || symbol) && block === null) add("MISSING_SYSML_BLOCK", "sourceRole/primarySymbol set without a valid block");
    if (role === "authoritative-model" && !symbol) add("MISSING_PRIMARY_SYMBOL", "needs primarySymbol");
    if (symbol && block !== null && !qualifiedNames(block).has(symbol)) add("SYMBOL_NOT_DECLARED", `primarySymbol \`${symbol}\` not declared`);
    return out;
  }

  const renderSysmlSection = (sysml, nl = "\n") =>
    [SYSML_HEADING, "", SYSML_HINT, "", "```sysml", ...sysml.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n"), "```"].join(nl) + nl;
  function replaceSysmlBlock(text, sysml) {
    const nl = text.includes("\r\n") ? "\r\n" : "\n", n = parse(text), hits = sectionOffsets(n, SYSML_HEADING);
    const section = renderSysmlSection(sysml, nl);
    if (hits.length) {
      const normOff = hits[0][1];
      const cut = normOff + (nl === "\r\n" ? (n.text.slice(0, normOff).match(/\n/g) || []).length : 0);
      return text.slice(0, cut) + section;
    }
    const hasFooter = n.h2.some(([, h]) => h === SOURCE_HEADING);
    return text.replace(/[\r\n]+$/, "") + nl.repeat(hasFooter ? 2 : 4) + section;
  }

  /* ---- rerun / add-onto-existing -------------------------------------------------
   * Ruleset 16.4: EA-owned content refreshes, human content is preserved.
   *   user zone       everything before the first managed heading: kept byte-for-byte
   *   frontmatter     id and uid never change; EA_OWNED_KEYS refresh; all other keys kept
   *   Source: EA      replaced
   *   SysML v2        replaced
   * A different `type` for the same uid is a CONFLICT and nothing is written. */
  function managedStart(n) {
    const hits = n.h2.filter(([, h]) => h === SOURCE_HEADING || h === SYSML_HEADING);
    return hits.length ? hits[0][0] : n.text.length;
  }
  function splitNote(text) {
    const n = parse(text), cut = managedStart(n);
    const head = n.text.slice(0, cut), footer = n.text.slice(cut);
    const srcHits = sectionOffsets(n, SOURCE_HEADING), sysHits = sectionOffsets(n, SYSML_HEADING);
    const srcText = sectionText(n, SOURCE_HEADING);
    return { n, head, footer, source: srcText ? srcText.replace(/\n+$/, "") : null, hasSysml: sysHits.length > 0, srcHits };
  }
  function patchFrontmatter(head, generatedMeta, generatedKeys) {
    const lines = head.split("\n"), log = [];
    const fmIdx = (key) => { const close = lines.indexOf("---", 1); for (let i = 1; i < close; i++) if (lines[i].startsWith(key + ":")) return i; return -1; };
    for (const key of EA_OWNED_KEYS) {
      if (!(key in generatedMeta)) continue;
      const line = `${key}: ${generatedMeta[key]}`, i = fmIdx(key);
      if (i >= 0) {
        if (lines[i] !== line) { log.push(`${key}: ${lines[i].slice(key.length + 2)} -> ${generatedMeta[key]}`); lines[i] = line; }
      } else {
        let at = lines.indexOf("---", 1);               // default: just before the closing fence
        for (let g = generatedKeys.indexOf(key) - 1; g >= 0; g--) { const j = fmIdx(generatedKeys[g]); if (j >= 0) { at = j + 1; break; } }
        lines.splice(at, 0, line); log.push(`${key}: (added) ${generatedMeta[key]}`);
      }
    }
    return { text: lines.join("\n"), log };
  }
  function mergeNote(existing, generated) {
    const nlE = existing.includes("\r\n") ? "\r\n" : "\n";
    const E = splitNote(existing), G = splitNote(generated);
    if (E.n.meta.uid !== G.n.meta.uid) return { action: "conflict", reason: "UID_MISMATCH", text: existing, log: [] };
    if (E.n.meta.type !== G.n.meta.type) return { action: "conflict", reason: `TYPE_CHANGED ${E.n.meta.type} -> ${G.n.meta.type}`, text: existing, log: [] };
    const patched = patchFrontmatter(E.head, G.n.meta, G.n.keys);
    const head = patched.text, log = patched.log;
    // Rebuild the footer from the generated note, in the existing note's line endings.
    const gFooterSrc = G.source, gSysml = extractSysml(generated);
    let out = head.replace(/\n+$/, "") ;
    const gap = "\n\n\n\n";
    if (gFooterSrc) out += gap + gFooterSrc + "\n\n" + renderSysmlSection(gSysml, "\n").replace(/\n$/, "") + "\n";
    else if (gSysml !== null) out += gap + renderSysmlSection(gSysml, "\n");
    else out += "\n";
    if (nlE === "\r\n") out = out.replace(/\n/g, "\r\n");
    return { action: out === existing ? "unchanged" : "merge", text: out, log };
  }
  const indexByUid = (files) => { const m = new Map(); for (const [path, text] of files) { try { const u = parse(text).meta.uid; if (u) m.set(u, path); } catch (_) {} } return m; };

  /* ---- ZIP (stored, no compression) ------------------------------------------- */
  let CRC = null;
  const crc32 = (b) => { if (!CRC) { CRC = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

  /* ---- Narrow, human-initiated edits used by the Workbench Review (D-0025). They touch the frontmatter value or one flag
   * callout in the user zone, never `## Source: EA` or `## SysML v2`, and return the new text; the caller writes it. ---- */
  const FLAG_RE = /^> \[!(flag\w+)\] (.*)\n((?:>.*(?:\n|$))*)/gm;
  const crlf = (orig, text) => (orig.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text);
  function setFrontmatterField(text, key, value) {
    const n = parse(text);
    if (!/^[A-Za-z][\w-]*$/.test(key)) return { text, changed: false, reason: "BAD_KEY" };
    const v = String(value).trim();
    if (/[\n\r]/.test(v)) return { text, changed: false, reason: "BAD_VALUE" };
    const quoted = v === "" ? "" : /^[\s'"]|[:#]\s|\s$|^[-?!&*|>%@`]/.test(v) ? JSON.stringify(v) : v;
    const fm = n.text.slice(4, n.fmBlockEnd), re = new RegExp(`^${key}:.*$`, "m");
    if (!re.test(fm)) return { text, changed: false, reason: "FIELD_MISSING" };
    const out = n.text.slice(0, 4) + fm.replace(re, quoted === "" ? `${key}:` : `${key}: ${quoted}`) + n.text.slice(n.fmBlockEnd);
    return { text: crlf(text, out), changed: out !== n.text, reason: "" };
  }
  function removeFlag(text, type, title, nth = 0) {
    const n = parse(text), zoneEnd = managedStart(n), zoneStart = n.fmEnd, zone = n.text.slice(zoneStart, zoneEnd);
    let i = 0, hit = null;
    for (const m of zone.matchAll(FLAG_RE)) { if (m[1] === type && m[2].trim() === String(title).trim()) { if (i === nth) { hit = m; break; } i++; } }
    if (!hit) return { text, removed: false, reason: "FLAG_NOT_FOUND" };
    let start = zoneStart + hit.index, end = start + hit[0].length;
    if (n.text.slice(end, end + 1) === "\n" && (start === 0 || n.text.slice(start - 1, start) === "\n")) end++;      // keep one blank line, not two
    const out = n.text.slice(0, start) + n.text.slice(end);
    return { text: crlf(text, out), removed: true, reason: "" };
  }

  // ZIP32, stored. Explicit DOS directory and archive attributes for Windows Explorer.
  // Reject unrepresentable archives rather than truncating fields into a corrupt ZIP.
  function zip(entries) {
    const enc = new TextEncoder(), parts = [], central = [], files = new Map(), dirs = new Map();
    const fold = p => p.normalize("NFC").toLowerCase();
    const safe = p => typeof p === "string" && p.split("/").every(s => s && s !== "." && s !== ".." && !/[\\<>:"|?*\x00-\x1f]|[. ]$/.test(s) && !/^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i.test(s));
    for (const [path, data] of entries) {
      if (!safe(path) || !(data instanceof Uint8Array)) throw Error("Invalid ZIP entry: " + path);
      const key = fold(path);
      if (files.has(key) || dirs.has(key)) throw Error("Duplicate or conflicting ZIP path: " + path);
      files.set(key, [path, data]);
      const seg = path.split("/");
      for (let i = 1; i < seg.length; i++) {
        const dir = seg.slice(0, i).join("/"), k = fold(dir);
        if (files.has(k) || (dirs.has(k) && dirs.get(k) !== dir)) throw Error("Conflicting ZIP directory: " + dir);
        dirs.set(k, dir);
      }
    }
    const inventory = [...Array.from(dirs.values(), p => [p + "/", new Uint8Array(0), true]), ...Array.from(files.values(), ([p, d]) => [p, d, false])];
    const max = 0xffffffff, limit = (n, m, label) => { if (!Number.isSafeInteger(n) || n >= m) throw Error("ZIP32 limit exceeded: " + label); };
    limit(inventory.length, 0xffff, "entry count (including directories)");
    let off = 0;
    const u16 = v => [v & 255, (v >>> 8) & 255], u32 = v => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    for (const [path, data, directory] of inventory) {
      const name = enc.encode(path), crc = crc32(data);
      limit(name.length, 0xffff, path); limit(data.length, max, path);
      const local = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)]);
      parts.push(local, name, data);
      central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(directory ? 0x10 : 0x20), ...u32(off)]), name);
      off += local.length + name.length + data.length; limit(off, max, "local records");
    }
    const cdSize = central.reduce((s, x) => s + x.length, 0);
    limit(cdSize, max, "central directory"); limit(off + cdSize + 22, max, "archive size");
    const end = new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(inventory.length), ...u16(inventory.length), ...u32(cdSize), ...u32(off), 0, 0]);
    const out = new Uint8Array(off + cdSize + end.length); let p = 0;
    for (const x of [...parts, ...central, end]) { out.set(x, p); p += x.length; }
    return out;
  }
  // Read actual output, not the writer's inventory; reconcile every file's bytes.
  function verifyZip(bytes, entries) {
    const expected = new Map(entries);
    if (expected.size !== entries.length) throw Error("Duplicate expected ZIP paths");
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), u16 = p => v.getUint16(p, true), u32 = p => v.getUint32(p, true);
    const dec = new TextDecoder("utf-8", {fatal:true}), seen = new Set(), dirs = new Set(), required = new Set();
    for (const path of expected.keys()) { const s = path.split("/"); for (let i=1;i<s.length;i++) required.add(s.slice(0,i).join("/")+"/"); }
    const end = bytes.length - 22;
    if (end < 0 || u32(end) !== 0x06054b50 || u16(end+4) || u16(end+6) || u16(end+20) || u16(end+8)!==u16(end+10)) throw Error("Invalid ZIP end record");
    const count=u16(end+10), start=u32(end+16);
    if (start+u32(end+12)!==end || count!==expected.size+required.size) throw Error("ZIP inventory mismatch");
    let p=start, localEnd=0, payloadBytes=0;
    for (let i=0;i<count;i++) {
      if (p+46>end || u32(p)!==0x02014b50) throw Error("Invalid central record");
      const n=u16(p+28), extra=u16(p+30), comment=u16(p+32), size=u32(p+24), crc=u32(p+16), off=u32(p+42);
      if (p+46+n+extra+comment>end || extra || comment || u16(p+8)!==0x0800 || u16(p+10)!==0 || u32(p+20)!==size || off!==localEnd || off+30>start || u32(off)!==0x04034b50) throw Error("Invalid ZIP entry metadata");
      const name=dec.decode(bytes.subarray(p+46,p+46+n)), dataStart=off+30+n;
      if (u16(off+6)!==0x0800 || u16(off+8)!==0 || u32(off+14)!==crc || u32(off+18)!==size || u32(off+22)!==size || u16(off+26)!==n || u16(off+28)!==0 || dataStart+size>start || dec.decode(bytes.subarray(off+30,dataStart))!==name) throw Error("ZIP local/central mismatch: "+name);
      const data=bytes.subarray(dataStart,dataStart+size);
      if (crc32(data)!==crc || seen.has(name) || dirs.has(name)) throw Error("ZIP CRC or duplicate entry: "+name);
      if (name.endsWith("/")) {
        if (!required.has(name) || size!==0 || !(u32(p+38)&0x10)) throw Error("Invalid ZIP directory: "+name);
        dirs.add(name);
      } else {
        const original=expected.get(name);
        if (!original || !(u32(p+38)&0x20) || original.length!==size || !data.every((b,j)=>b===original[j])) throw Error("ZIP file differs: "+name);
        seen.add(name); payloadBytes+=size;
      }
      localEnd=dataStart+size; p+=46+n+extra+comment;
    }
    if (p!==end || localEnd!==start || seen.size!==expected.size || dirs.size!==required.size) throw Error("ZIP file count or layout mismatch");
    return {files:seen.size,directories:dirs.size,payloadBytes,archiveBytes:bytes.length};
  }
  return { SYSML_HEADING, SOURCE_HEADING, EA_OWNED_KEYS, parse, observeNumberedId, reserveNextNumberedId, partStorageId, decodePartStorageId, partNativePackage, validPhysicalStorageId, noteIdentity, identityInventory, identityWriteClashes, retiredNumberedIdentity, partIdentifierInventory, extractSysml, qualifiedNames, validate, renderSysmlSection, replaceSysmlBlock, mergeNote, indexByUid, crc32, zip, verifyZip, setFrontmatterField, removeFlag };
})();
if (typeof module !== "undefined") module.exports = MDSE;
