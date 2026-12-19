// JSON embedded in a classic HTML script must not contain a raw "<".
// JSON decoding restores the exact original characters (including plugin bytes).
export function inlineScriptJson(value){
  const json=JSON.stringify(value);
  if(typeof json!=="string")throw Error("Cannot serialize inline script JSON");
  return json.replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
}
