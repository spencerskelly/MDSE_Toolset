// Synthetic CI only. Shared assertions run in Node and actual Electron main process.
import assert from "node:assert/strict";
import {runLoadTests} from "./load-check.mjs";
const [binary,expectedHash,...rest]=process.argv.slice(2);
assert.equal(rest.length,0);
console.log(JSON.stringify(runLoadTests(binary,expectedHash),null,2));
