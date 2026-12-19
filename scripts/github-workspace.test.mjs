import test from "node:test";
import assert from "node:assert/strict";
import {githubTarget,parseGithubRegistry,githubIdentity,githubPolicy,githubReview,githubApprovalObservation,GITHUB_REGISTRY} from "./github-workspace.mjs";
const t=githubTarget("github.example.test","engineering/vault","123"),base="a".repeat(40),head="b".repeat(40),b=t.prefix;
const reg={schema:1,instance:t.host,repositoryId:123,authors:[{userId:1,code:"engineera----",active:true,previousCodes:[]},{userId:2,code:"engineerb----",active:true,previousCodes:["oldauthor----"]}]};
const repo={id:123,full_name:t.repo,html_url:t.url,private:true,visibility:"private",archived:false,disabled:false,default_branch:"main",permissions:{push:true},clone_url:t.url+".git",ssh_url:"git@github.example.test:engineering/vault.git"};
const main={name:"main",protected:true,commit:{sha:base}},source={name:"eco/test",protected:false,commit:{sha:head}};
const protection={enforce_admins:{enabled:true},allow_force_pushes:{enabled:false},allow_deletions:{enabled:false},required_conversation_resolution:{enabled:true},required_pull_request_reviews:{dismiss_stale_reviews:true,require_last_push_approval:true,required_approving_review_count:1,bypass_pull_request_allowances:{users:[],teams:[],apps:[]}},required_status_checks:{strict:true,contexts:["MDSE"],checks:[{context:"MDSE",app_id:42}]}};
const pr={number:4,state:"open",draft:false,user:{id:1,type:"User"},base:{repo:{id:123},ref:"main",sha:base},head:{repo:{id:123},ref:"eco/test",sha:head}};
const review={id:7,user:{id:2,type:"User"},author_association:"MEMBER",state:"APPROVED",commit_id:head,submitted_at:"2026-12-18T00:00:00Z"};
const check={id:8,name:"MDSE",app:{id:42},head_sha:head,status:"completed",conclusion:"success"};
const regPath=b+"/contents/"+encodeURIComponent(GITHUB_REGISTRY)+"?ref="+base,prPath=b+"/pulls/4",reviewPath=prPath+"/reviews?per_page=100",checkPath=b+"/commits/"+head+"/check-runs?filter=latest&per_page=100";
function mock(overrides={}){
 const m={[b]:repo,user:{id:1,type:"User",login:"renamed"},[b+"/branches/main"]:main,[regPath]:JSON.stringify(reg),[b+"/branches/eco%2Ftest"]:source,[b+"/branches/main/protection"]:protection,[b+"/pulls?state=open&base=main&head=engineering%3Aeco%2Ftest&per_page=100"]:[pr],[prPath]:pr,[reviewPath]:[review],[checkPath]:{total_count:1,check_runs:[check]},...overrides};
 return async e=>{if(!(e in m)||m[e] instanceof Error)throw Error("unavailable");return structuredClone(m[e]);};
}
test("GitHub target, immutable account binding and historical aliases",async()=>{
 const a=await githubIdentity(mock(),t);assert.equal(a.authorCode,"engineera----");assert.equal(a.authorizesWrite,false);
 assert.throws(()=>githubTarget("https://github.example.test",t.repo,"123"));
 assert.throws(()=>parseGithubRegistry(JSON.stringify({...reg,repositoryId:124}),t));
 const duplicate=structuredClone(reg);duplicate.authors[1].previousCodes.push("engineera----");assert.throws(()=>parseGithubRegistry(JSON.stringify(duplicate),t),/Duplicate/);
 for(const bad of [{[b]:{...repo,private:false}},{user:{id:1,type:"Bot",login:"bot"}},{user:{id:3,type:"User",login:"unknown"}},{[b+"/branches/main"]:{...main,protected:false}}])await assert.rejects(githubIdentity(mock(bad),t));
});
test("GitHub policy observations hold on bypass, missing protection and unpinned checks",async()=>{
 const a=await githubIdentity(mock(),t);assert.equal((await githubPolicy(mock(),t,a)).status,"observations-match");
 for(const p of [Error("permissions"),{...protection,enforce_admins:{enabled:false}},{...protection,required_pull_request_reviews:{...protection.required_pull_request_reviews,bypass_pull_request_allowances:{users:[{id:3}],teams:[],apps:[]}}},{...protection,required_status_checks:{strict:true,contexts:["MDSE"],checks:[{context:"MDSE",app_id:-1}]}}])assert.equal((await githubPolicy(mock({[b+"/branches/main/protection"]:p}),t,a)).status,"review-required");
});
test("GitHub PR links require clean exact published branch and matching remotes",async()=>{
 const a=await githubIdentity(mock(),t),local={clean:true,branch:"eco/test",head,fetchUrls:[repo.clone_url],pushUrls:[repo.ssh_url]};
 assert.equal((await githubReview(mock(),t,a,local)).url,t.url+"/pull/4");
 for(const bad of [{...local,clean:false},{...local,branch:"main"},{...local,head:base},{...local,pushUrls:["wrong"]}])await assert.rejects(githubReview(mock(),t,a,bad));
});
test("GitHub exact-head review/check evidence never grants merge authority",async()=>{
 const a=await githubIdentity(mock(),t),r=await githubApprovalObservation(mock(),t,a,4,head);
 assert.equal(r.status,"observations-match");assert.equal(r.authorizesMerge,false);assert.deepEqual(r.reviews,[{id:7,userId:2,commit:head}]);
 for(const bad of [{[reviewPath]:[{...review,commit_id:base}]},{[reviewPath]:[{...review,user:{id:1,type:"User"}}]},{[reviewPath]:[{...review,user:{id:3,type:"User"}}]},{[reviewPath]:[review,{...review,id:9,state:"DISMISSED",submitted_at:"2026-12-18T01:00:00Z"}]},{[checkPath]:{total_count:1,check_runs:[{...check,app:{id:99}}]}},{[checkPath]:{total_count:1,check_runs:[{...check,conclusion:"failure"}]}},{[prPath]:{...pr,base:{...pr.base,sha:head}}},{[prPath]:{...pr,head:{...pr.head,repo:{id:999}}}}])await assert.rejects(githubApprovalObservation(mock(bad),t,a,4,head));
 const api=mock();let n=0;await assert.rejects(githubApprovalObservation(async e=>e===reviewPath&&++n===2?[{...review,id:11}]:api(e),t,a,4,head),/changed/);
});
