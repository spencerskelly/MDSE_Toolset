import test from "node:test";
import assert from "node:assert/strict";
import {workspaceProvider} from "./git-workspace-provider.mjs";
const head="a".repeat(40),host="github.example.test",lab="gitlab.example.test",authors=[{userId:7,code:"engineera----",previousCodes:["oldauthor----"],active:true}];
const gh={schema:1,provider:"github",host,repository:"engineering/vault",repositoryId:123},gl={schema:1,provider:"gitlab",host:lab,projectId:123};
function fixture(config){
 const g=config.provider==="github",p=g?"repos/engineering/vault":"projects/123",url="https://"+config.host+"/engineering/vault";
 const entries=g?{[p]:{id:123,full_name:"engineering/vault",html_url:url,private:true,visibility:"private",archived:false,disabled:false,default_branch:"main",permissions:{push:true}},user:{id:7,type:"User",login:"renamed"},[p+"/branches/main"]:{name:"main",protected:true,commit:{sha:head}},[p+"/contents/.mdse-github-identities.json?ref="+head]:JSON.stringify({schema:1,instance:host,repositoryId:123,authors})}:{[p]:{id:123,web_url:url,path_with_namespace:"engineering/vault",visibility:"private",archived:false,default_branch:"main",permissions:{project_access:{access_level:30}}},user:{id:7,state:"active",bot:false,username:"renamed"},[p+"/repository/branches/main"]:{name:"main",protected:true,commit:{id:head}},[p+"/repository/files/.mdse-gitlab-identities.json/raw?ref="+head]:JSON.stringify({schema:1,instance:lab,projectId:123,authors})};
 const calls=[];
 return {calls,api:async endpoint=>{calls.push(endpoint);if(!(endpoint in entries))throw Error("unavailable");return structuredClone(entries[endpoint]);}};
}
test("provider selection rejects mixed, absent or unknown configuration before any API calls",()=>{
 const api=()=>assert.fail("unexpected API");
 for(const c of [null,{...gh,provider:"auto"},{...gh,projectId:123},{...gl,repository:"engineering/vault"},{...gh,repositoryId:"123"}])assert.throws(()=>workspaceProvider(c,api));
 assert.throws(()=>workspaceProvider(gh,null));
});
test("both real adapters normalize account observations without equating provider identities",async()=>{
 const a=fixture(gh),b=fixture(gl),x=workspaceProvider(gh,a.api),y=workspaceProvider(gl,b.api);
 const i=await x.identity(),j=await y.identity();
 assert.equal(i.authorCode,j.authorCode);assert.equal(i.userId,j.userId);
 assert.equal(i.provider,"github");assert.equal(j.provider,"gitlab");assert.notEqual(i.host,j.host);
 assert.equal(i.authorizesWrite,false);assert.equal(j.authorizesMerge,false);
 await assert.rejects(y.policy(i),/Selected provider/);
 assert(!b.calls.some(e=>e.includes("protected_branches")));
 const result=await x.policy(i);assert.equal(result.status,"review-required");assert.equal(result.authorizesMerge,false);
});
test("selected provider config is captured; unavailable provider cannot trigger fallback",async()=>{
 const c={...gh},f=fixture(c),x=workspaceProvider(c,f.api);c.provider="gitlab";c.host=lab;
 assert.equal((await x.identity()).provider,"github");
 const calls=[];const y=workspaceProvider(gl,async e=>{calls.push(e);throw Error("unreachable");});
 await assert.rejects(y.identity(),/unreachable/);assert.deepEqual(calls,["projects/123"]);
});
