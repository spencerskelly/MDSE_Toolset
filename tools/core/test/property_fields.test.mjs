import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PROPERTY_ENUMS,PROPERTY_RULES,propertyRead,propertyValidate,propertyOptions,propertyCategoryError,propertyFrontmatterError} from "../src/property_fields.ts";
const schema=JSON.parse(readFileSync(new URL("../../../governance/schemas/properties.json",import.meta.url),"utf8"));
test("approved property binding lists match governance",()=>{
 for(const [k,v] of Object.entries(PROPERTY_ENUMS))assert.deepEqual(v,schema.properties.find(p=>p.name===k).values,k);
 for(const k of Object.keys(PROPERTY_RULES))assert.ok(schema.properties.some(p=>p.name===k),k);
});
test("missing, legacy, valid, unsupported remain distinct; no implicit coercion",()=>{
 assert.equal(propertyRead("level",undefined).state,"not_recorded");assert.equal(propertyRead("level","unknown").state,"legacy");
 assert.equal(propertyRead("level","part").state,"present");assert.equal(propertyRead("level",0).state,"legacy");assert.equal(propertyRead("level",false).state,"legacy");
 assert.equal(propertyRead("unapproved","x").state,"unsupported");assert.ok(propertyValidate("unapproved","x"));
 assert.equal(propertyOptions("level","unknown").at(-1).value,"unknown");assert.ok(propertyValidate("level","Review"));
 assert.equal(propertyValidate("partCategory","Review"),null);assert.equal(propertyValidate("controlMethod","review"),null);
});
test("dates, URLs and classification constraints",()=>{
 assert.equal(propertyValidate("ecrDate","2028-02-29"),null);assert.ok(propertyValidate("ecrDate","2026-02-29"));
 assert.ok(propertyValidate("jiraUrl","https://"));assert.equal(propertyValidate("jiraUrl","https://example.invalid/browse/X-1"),null);
 assert.ok(propertyValidate("reason","a\nb"));assert.ok(propertyCategoryError("Part","Charger"));assert.equal(propertyCategoryError("Part","Review"),null);
 assert.ok(propertyFrontmatterError("---\nlevel: part\nlevel: assembly\n---\n","level"));assert.ok(propertyFrontmatterError("---\nlevel: |\n  old\n---\n","level"));
});
