import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveCatalog, renderSysml} from './concept-library.mjs';
const load = p => JSON.parse(readFileSync(new URL(p,import.meta.url)));
const catalog = load('../governance/concepts/candidate.json');
const profile = load('../governance/schemas/workspace-layout.0.2.candidate.json');
const clone = () => structuredClone(catalog);
const add = (c,key,parents,features=[]) => c.concepts.push({key,parents,features,folder:'0_Concepts/05_Concept_Review'});
test('all concepts resolve, generated model is current, no concrete values', () => {
  const result = resolveCatalog(catalog,profile);
  assert.equal(result.size,catalog.concepts.length);
  assert.equal(renderSysml(catalog,profile),readFileSync(new URL('../governance/concepts/candidate.sysml',import.meta.url),'utf8'));
  assert(!renderSysml(catalog,profile).includes(' = '));
});
test('transitive property and action inheritance retains origin without copying', () => {
  const c = clone(); add(c,'ExampleResistor',['Thermistor']);
  const fields = resolveCatalog(c,profile).get('ExampleResistor');
  assert.equal(fields.find(f=>f.name==='mass').declaredBy,'PhysicalObject');
  assert.equal(fields.find(f=>f.name==='nominalResistance').declaredBy,'Resistor');
  assert.equal(fields.find(f=>f.name==='provideResistance').declaredBy,'Resistor');
  assert.equal(fields.find(f=>f.name==='referenceTemperature').declaredBy,'Thermistor');
  assert(!fields.some(f=>f.name==='ratedOutputPower'));
  assert(!resolveCatalog(c,profile).get('Firmware').some(f=>f.name==='mass'));
  assert.match(renderSysml(c,profile),/abstract part def ExampleResistor :> Thermistor \{\s*\}/);
});
test('diamond deduplicates identical declaration; independent conflicts hold',()=>{
  const c=clone(); add(c,'Left',['Component']); add(c,'Right',['Component']); add(c,'Diamond',['Left','Right']);
  assert.equal(resolveCatalog(c,profile).get('Diamond').filter(f=>f.name==='mass').length,1);
  add(c,'Conflict',['Resistor','ElectricalModule']);
  assert.throws(()=>resolveCatalog(c,profile),/Ambiguous feature/);
});
test('missing parents and cycles fail closed',()=>{
  const c=clone(); add(c,'Unknown',['NotFound']); assert.throws(()=>resolveCatalog(c,profile),/Missing parent/);
  const d=clone(); add(d,'One',['Two']); add(d,'Two',['One']); assert.throws(()=>resolveCatalog(d,profile),/cycle/);
});
test('unreviewed override and assigned value fail closed',()=>{
  const c=clone(); const f={name:'mass',kind:'attribute',type:'ScalarValues::Real',unit:'kg',multiplicity:'0..1'};
  add(c,'Override',['Component'],[f]); assert.throws(()=>resolveCatalog(c,profile),/redefinition/);
  const d=clone(); add(d,'Value',['Component'],[{...f,name:'specificMass',value:2}]); assert.throws(()=>resolveCatalog(d,profile),/Unexpected feature/);
});
test('expanded families preserve distinctions and transitive feature origins', () => {
  const result = resolveCatalog(catalog,profile);
  const field = (k,n) => result.get(k).find(f=>f.name===n);
  assert.equal(field('PowerPCBA','boardThickness').declaredBy,'PrintedCircuitBoardAssembly');
  assert.equal(field('BarePrintedCircuitBoard','copperLayerCount').declaredBy,'BarePrintedCircuitBoard');
  assert(!field('BarePrintedCircuitBoard','executeControl'));
  assert.equal(field('WireHarness','cableLength').declaredBy,'CableAssembly');
  assert.equal(field('Screw','mass').declaredBy,'PhysicalObject');
  assert(!field('FerriteCore','nominalInductance'));
  assert(!field('ConnectorHousing','positionCount'));
  assert.equal(field('CircuitBreaker','interruptRating').declaredBy,'CircuitBreaker');
  assert(!field('DeploymentPackage','mass'));
  assert.equal(catalog.concepts.find(c=>c.key==='IdentificationLabel').folder,'0_Concepts/05_Concept_Review');
});

test('threaded and qualitative features inherit without numeric unit fabrication', () => {
  const resolved=resolveCatalog(catalog,profile);
  for(const k of ['Screw','Bolt','Nut','ThreadedInsert']) {
    const fields=resolved.get(k);
    assert.equal(fields.find(f=>f.name==='threadPitch').declaredBy,'ThreadedFastener');
    assert.equal(fields.find(f=>f.name==='threadDesignation').type,'ScalarValues::String');
    assert.equal(fields.filter(f=>f.name==='threadPitch').length,1);
  }
  assert.equal(resolved.get('Wire').find(f=>f.name==='conductorMaterial').declaredBy,'ConductorProduct');
  const c=clone();add(c,'InvalidString',['Component'],[{name:'testText',kind:'attribute',type:'ScalarValues::String',unit:'kg',multiplicity:'0..1'}]);
  assert.throws(()=>resolveCatalog(c,profile),/must not declare a unit/);
});

test('0.1 numeric draft is still readable and unsupported schema fails closed',()=>{
  const c={schemaVersion:'mdse-concept-catalog/0.1',status:'review-candidate',concepts:[
    {key:'Example',folder:'0_Concepts/05_Concept_Review',parents:[],features:[{name:'mass',kind:'attribute',type:'ScalarValues::Real',unit:'kg',multiplicity:'0..1'}]}
  ]};
  assert.equal(resolveCatalog(c,profile).get('Example')[0].declaredBy,'Example');
  assert.throws(()=>resolveCatalog({...c,schemaVersion:'future'},profile),/Unsupported catalog/);
});
