import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as crypto from 'node:crypto';

test('public feedback keeps repeat likes unique, rejects self-verification and supports moderation', async()=>{
  const src=readFileSync('netlify/functions/product-feedback.mts','utf8');
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  let data,version=0;
  const store={getWithMetadata:async()=>data?{data:structuredClone(data),etag:String(version)}:null,
    setJSON:async(_key,next,condition)=>{
      assert.ok(version?condition.onlyIfMatch===String(version):condition.onlyIfNew);
      data=structuredClone(next);version++;return {modified:true};
    }};
  const modules={'@netlify/blobs':{getStore:()=>store},'node:crypto':crypto,'../../src/lib/site-data':{products:[{slug:'example'}]},'../../src/lib/netlify-runtime':{getNetlifyEnv:()=>'local-test'}};
  const sandbox={exports:{},require:id=>modules[id],URL,Response,crypto};
  vm.runInNewContext(js,sandbox);
  const device=crypto.randomUUID(), origin='https://example.test';
  const post=(input,admin=false)=>sandbox.exports.default(new Request(origin+'/api/product-feedback?product=example',{method:'POST',headers:{origin,'x-feedback-device':device,authorization:admin?'Bearer local-test':''},body:JSON.stringify(input)}));
  await post({action:'like'});assert.equal((await(await post({action:'like'})).json()).likes,1);
  const review=(await(await post({action:'review',text:'Example',verified:true})).json()).reviews[0];
  assert.equal(review.verified,false);
  assert.equal((await post({action:'verify',id:review.id})).status,403);
  assert.equal((await(await post({action:'verify',id:review.id},true)).json()).reviews[0].verified,true);
  await post({action:'report',id:review.id});assert.ok(Object.values(data.reviews)[0].reported);
  assert.deepEqual((await(await post({action:'hide',id:review.id},true)).json()).reviews,[]);
});
