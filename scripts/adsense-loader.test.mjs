import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as policy from '../src/lib/adsense-policy.mjs';
function loader(host,pathname="/",height){
 const appended=[];const exports={};
 const document={documentElement:{dataset:{homeAdV1:height}},querySelector:()=>null,createElement:()=>({setAttribute(name,value){this[name]=value;}}),head:{appendChild:s=>{appended.push(s);s.onload();}}};
 const code=ts.transpileModule(fs.readFileSync('src/lib/adsense-browser.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(code,{exports,require:()=>policy,window:{location:{hostname:host,pathname}},document,Promise,Error});
 return {load:exports.loadAdSense,crosses:exports.crossesAdChannel,appended};
}
test('preview loader never creates a script; production callers share one script',async()=>{
 for(const host of ['localhost','127.0.0.1','preview--dfmoa.netlify.app']){const x=loader(host);await assert.rejects(x.load());assert.equal(x.appended.length,0);}
 const x=loader('www.dfmoa.com');await Promise.all([x.load(),x.load(),x.load()]);assert.equal(x.appended.length,1);assert.match(x.appended[0].src,/ca-pub-2271072565444318/);
});
test('only the Korean root tags Auto ads and crossing its boundary needs a new document',async()=>{
 const home=loader('www.dfmoa.com');await home.load();
 assert.equal(home.appended[0]['data-ad-channel'],'6494919170');
 assert.equal(home.crosses('/'),false);
 for(const path of ['/en','/ja','/zh','/search','/product/test']){
   assert.equal(home.crosses(path),true);
   const other=loader('www.dfmoa.com',path);await other.load();
   assert.equal(other.appended[0]['data-ad-channel'],undefined);
   assert.equal(other.crosses('/'),true);assert.equal(other.crosses('/category'),false);
 }
});
test('export retains the exact authorized ads.txt publisher record',()=>{
 const expected='google.com, pub-2271072565444318, DIRECT, f08c47fec0942fa0';
 assert.equal(fs.readFileSync('public/ads.txt','utf8').trim(),expected);
 if(fs.existsSync('out/ads.txt'))assert.equal(fs.readFileSync('out/ads.txt','utf8').trim(),expected);
});

test('the home Auto ad loader uses the enrolled revenue channel before insertion',async()=>{
 for(const [height,channel] of [['90','6493853511'],['250','5180771847']]){
   const x=loader('www.dfmoa.com','/',height);
   await Promise.all([x.load(),x.load()]);
   assert.equal(x.appended.length,1);
   assert.equal(x.appended[0]['data-ad-channel'],channel);
   assert.equal(x.crosses('/search'),true);
 }
});
