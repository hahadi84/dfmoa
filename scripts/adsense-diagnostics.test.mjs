import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as policy from '../src/lib/adsense-policy.mjs';
const require = createRequire(import.meta.url);

async function mount(host, fail = false, serverSnapshot = false, path = '/product/test', height, requestScope) {
  const effects=[], diagnostics=[], resize=[], mutations=[];
  const attributes=new Map();let pushes=0, loads=0, ref=0, state=0;
  const element={isConnected:true,getAttribute:key=>attributes.get(key)??null,getBoundingClientRect:()=>({width:320,height:280})};
  const react={useRef:()=>({current:ref++===0?element:element}),useState:initial=>[++state===1?initial:'waiting', state===1?()=>{}:value=>diagnostics.push(value)],useEffect:fn=>effects.push(fn),useSyncExternalStore:(_,snapshot,server)=>serverSnapshot?server():snapshot()};
  const exports={};
  const code=ts.transpileModule(fs.readFileSync('src/components/ad-banner.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{exports,document:{documentElement:{dataset:{homeAdV1:height}}},require:id=>id==='react'?react:id==='next/navigation'?{usePathname:()=>path}:id.includes('adsense-policy')?policy:id.includes('adsense-browser')?{loadAdSense:()=>{loads++;return Promise.resolve();}}:require(id),window:{location:{hostname:host},adsbygoogle:{push:()=>{pushes++;if(fail)throw Error('ad failure');}}},ResizeObserver:class{constructor(fn){resize.push(fn);}observe(){}disconnect(){}},IntersectionObserver:class{constructor(fn){this.fn=fn;}observe(){this.fn([{isIntersecting:true}]);}disconnect(){}},MutationObserver:class{constructor(fn){mutations.push(fn);}observe(){}disconnect(){}}});
  const tree=exports.AdBanner({placement:requestScope?'top':'results',requestScope});
  const cleanups=effects.map(fn=>fn());await Promise.resolve();await Promise.resolve();
  return {tree,diagnostics,attributes,resize,mutations,counts:()=>({pushes,loads}),cleanup:()=>cleanups.forEach(fn=>fn?.())};
}
test('search ad requires completed price content and does not refresh across search updates', async () => {
  const ready = {resolved:true,hasRecentPrice:true,hasError:false,hasChoices:false};
  assert.equal(policy.hasSearchAdContent(ready),true);
  for(const reject of [{resolved:false},{hasRecentPrice:false},{hasError:true},{hasChoices:true}]) {
    assert.equal(policy.hasSearchAdContent({...ready,...reject}),false);
  }
  const scope = {};
  const initial = await mount('www.dfmoa.com', false, false, '/search', undefined, scope);
  assert.equal(initial.counts().pushes,1);
  initial.cleanup();
  const again = await mount('www.dfmoa.com', false, false, '/search', undefined, scope);
  assert.equal(again.counts().pushes,0);
  assert.equal(again.diagnostics.at(-1),'retired');
  again.cleanup();
});
test('diagnostics distinguish errors and filled state without retrying the submitted slot',async()=>{
  const failed=await mount('www.dfmoa.com',true);
  assert.deepEqual(failed.counts(),{pushes:1,loads:1});assert.equal(failed.diagnostics.at(-1),'push-error');
  failed.resize.forEach(fn=>fn());assert.equal(failed.counts().pushes,1);assert.equal(failed.diagnostics.at(-1),'push-error');failed.cleanup();
  const success=await mount('www.dfmoa.com');success.attributes.set('data-ad-status','unfilled');success.mutations.forEach(fn=>fn());
  assert.equal(success.diagnostics.at(-1),'unfilled');assert.equal(success.counts().pushes,1);success.cleanup();
});
test('preview diagnostics do not call the loader or push ads',async()=>{
  const preview=await mount('127.0.0.1');assert.deepEqual(preview.counts(),{pushes:0,loads:0});
  assert.equal(preview.tree.props['data-ad-state'],'preview-blocked');preview.cleanup();
});
test('initial server snapshot reserves space without showing a development placeholder or requesting ads',async()=>{
 const initial=await mount('www.dfmoa.com',false,true);
 assert.deepEqual(initial.counts(),{pushes:0,loads:0});
 assert.equal(initial.tree.props.children[1].props.children,null);
 initial.cleanup();
 const preview=await mount('localhost');
 assert.equal(preview.tree.props.children[1].props.children.props.className,'ad-banner__placeholder');
 preview.cleanup();
});

test('optimized inventory is distinct from empty inventory and language labels follow the page',async()=>{
 for(const [path,label] of [['/en/guide/korea-duty-free-shopping-list','Advertisement'],['/ja','広告'],['/zh','广告']]){
  const ad=await mount('www.dfmoa.com',false,false,path);
  assert.equal(ad.tree.props['aria-label'],label);
  ad.attributes.set('data-ad-status','unfill-optimized');ad.mutations.forEach(fn=>fn());
  assert.equal(ad.diagnostics.at(-1),'optimized');
  ad.resize.forEach(fn=>fn());assert.equal(ad.counts().pushes,1);
  ad.cleanup();
 }
 const css=fs.readFileSync('src/app/adsense.css','utf8');
 assert.match(css,/data-ad-state="unfilled"/);
 assert.doesNotMatch(css,/data-ad-state="(?:filled|optimized)"/);
});

test('manual home ads carry the assigned channel and issue one request per unit',async()=>{
 for(const [height,channel] of [['90','6493853511'],['250','5180771847']]){
   const ad=await mount('www.dfmoa.com',false,false,'/',height);
   assert.equal(ad.tree.props.children[1].props.children.props['data-ad-channel'],channel);
   assert.equal(ad.counts().pushes,1);
   ad.cleanup();
 }
});
