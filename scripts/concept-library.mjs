import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const identifier = /^[A-Za-z][A-Za-z0-9_]*$/;
export function resolveCatalog(catalog, profile) {
  if (!['mdse-concept-catalog/0.1','mdse-concept-catalog/0.2'].includes(catalog.schemaVersion) || catalog.status !== 'review-candidate') throw Error('Unsupported catalog');
  const folders = new Set();
  for (const [group, children] of Object.entries(profile.engineeringFolders['0_Concepts'])) {
    folders.add('0_Concepts/' + group);
    for (const child of children) folders.add('0_Concepts/' + group + '/' + child);
  }
  const byKey = new Map();
  for (const c of catalog.concepts) {
    if (!identifier.test(c.key) || byKey.has(c.key) || !folders.has(c.folder) || !Array.isArray(c.parents) || new Set(c.parents).size !== c.parents.length || !Array.isArray(c.features)) throw Error('Invalid or duplicate concept: ' + c.key);
    byKey.set(c.key, c);
    const names = new Set();
    for (const f of c.features) {
      if (!identifier.test(f.name) || names.has(f.name) || f.multiplicity !== '0..1' || !['attribute','action'].includes(f.kind)) throw Error('Invalid feature: ' + c.key + '.' + f.name);
      if (Object.keys(f).some(k => !['name','kind','type','unit','multiplicity'].includes(k))) throw Error('Unexpected feature field');
      if (f.kind === 'attribute') {
        if (['ScalarValues::Real','ScalarValues::Integer'].includes(f.type)) {
          if (typeof f.unit !== 'string' || !f.unit.trim()) throw Error('Invalid numeric unit');
        } else if (f.type === 'ScalarValues::String' && catalog.schemaVersion === 'mdse-concept-catalog/0.2') {
          if ('unit' in f) throw Error('Qualitative attributes must not declare a unit');
        } else throw Error('Invalid attribute type');
      }
      if (f.kind === 'action' && ('type' in f || 'unit' in f)) throw Error('Unexpected action data');
      names.add(f.name);
    }
  }
  const resolved = new Map(), active = new Set();
  function visit(key) {
    if (active.has(key)) throw Error('Specialization cycle: ' + key);
    if (resolved.has(key)) return resolved.get(key);
    const c = byKey.get(key);
    if (!c) throw Error('Missing parent: ' + key);
    active.add(key);
    const inherited = new Map();
    function add(f) {
      const previous = inherited.get(f.name);
      if (previous && previous.declaredBy !== f.declaredBy) throw Error('Ambiguous feature or unreviewed redefinition: ' + key + '.' + f.name);
      inherited.set(f.name, f);
    }
    for (const parent of c.parents) for (const f of visit(parent)) add(f);
    for (const f of c.features) add({...f, declaredBy: key});
    active.delete(key);
    const result = [...inherited.values()];
    resolved.set(key, result);
    return result;
  }
  for (const key of byKey.keys()) visit(key);
  return resolved;
}
export function renderSysml(catalog, profile) {
  const ordered = resolveCatalog(catalog, profile);
  const byKey = new Map(catalog.concepts.map(c => [c.key,c]));
  const lines = ['package MDSEConceptCandidate {', '    // Draft: scalar units are review conventions, not quantity typing.'];
  for (const key of ordered.keys()) {
    const c = byKey.get(key);
    lines.push('    abstract part def ' + c.key + (c.parents.length ? ' :> ' + c.parents.join(', ') : '') + ' {');
    for (const f of c.features) {
      if (f.kind === 'attribute') lines.push('        attribute ' + f.name + ' : ' + f.type + ' [' + f.multiplicity + '];' + (f.unit ? ' // review unit: ' + f.unit.replace(/[\r\n]/g,' ') : ''));
      else lines.push('        action ' + f.name + ' [' + f.multiplicity + '];');
    }
    lines.push('    }');
  }
  return lines.concat('}', '').join('\n');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const catalog = JSON.parse(readFileSync(new URL('../governance/concepts/candidate.json', import.meta.url)));
  const profile = JSON.parse(readFileSync(new URL('../governance/schemas/workspace-layout.0.2.candidate.json', import.meta.url)));
  if (process.argv[2] === '--sysml') process.stdout.write(renderSysml(catalog, profile));
  else process.stdout.write(JSON.stringify(Object.fromEntries(resolveCatalog(catalog, profile)), null, 2) + '\n');
}
