import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import ts from "typescript";
import * as time from "../src/lib/observation-policy.mjs";

function compile(file, window) {
  const source=readFileSync(new URL("../src/lib/"+file+".ts",import.meta.url),"utf8");
  const exports={};
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  Function("require","exports","window",js)(key=>{assert.equal(key,"./observation-policy.mjs");return time;},exports,window);
  return exports;
}
const {comparableQuotes,previousPrice,linkedEntries,fillPublic}=compile("purchase-comparison");
const now=Date.parse("2027-01-01T15:30:00+09:00");
const at=hours=>new Date(now-hours*3600000).toISOString();
const q={id:"code-1",manufacturerRef:"ref",storeId:"shilla",observedAt:at(0),krwPrice:213248,usdPrice:160};
const other={...q,storeId:"shinsegae",krwPrice:225000,observedAt:at(23)};
test("checkout excludes ambiguous, stale, future and mismatched times",()=>{
  assert.deepEqual(comparableQuotes([q,q,other],now),[other]);
  assert.deepEqual(comparableQuotes([q,{...other,observedAt:at(25)}],now),[q]);
  for(const h of [-1,73])assert.deepEqual(comparableQuotes([{...q,observedAt:at(h)}],now),[]);
  assert.equal(comparableQuotes([{...q,observedAt:at(72)}],now).length,1);
  assert.deepEqual(comparableQuotes([{...q,krwPrice:0}],now),[]);
});
test("copy only empty fields and invalidate only records tied to a changed price",()=>{
  const rows=fillPublic([{value:""},{value:""},{value:"129,000"},{value:""},{value:"179,000"}],[q,other]);
  assert.deepEqual(rows.map(x=>x.value),["","213,248","129,000","","179,000"]);
  assert.deepEqual(linkedEntries(rows,[{...q,observedAt:at(1)}]).map(x=>x.value),["","","129,000","","179,000"]);
  assert.equal(linkedEntries(rows,[{...q,id:"other"}])[1].value,"");
  assert.equal(linkedEntries(rows,[q])[1].value,"213,248");
});
test("previous distinct KST day for the identical item only, no USD guesses",()=>{
  const point=(date,changes={})=>({searchedAt:date,offers:[{...q,krwPrice:213872,...changes}]});
  const h={subject:{type:"product",key:"p"},points:[
    point("2027-01-01 00:01"),point("2026-12-31 12:00",{manufacturerRef:"other"}),
    point("2026-12-31 14:30",{storeId:"lotte"}),point("2026-12-30 11:00"),
    point("2026-12-29 15:00"),point("2026-12-31 14:00",{id:"refill"}),
  ]};
  const r=previousPrice("p",q,h,now);
  assert.equal(r.date,"2026-12-30 11:00");
  assert.equal(r.krwChange,-624);
  assert.equal(r.usdChange,0);
  assert.equal(previousPrice("p",{...q,usdPrice:159.99},h,now).usdChange,-0.01);
  assert.equal(previousPrice("p",{...q,usdPrice:0},h,now).usdChange,null);
  assert.equal(previousPrice("x",q,h,now),undefined);
  assert.equal(previousPrice("p",q,{...h,points:[point("2026-09-28 08:00")]},now),undefined);
});
test("target persists on favorites, survives recent-product writes and is removed on unstar",()=>{
  const map=new Map();
  const storage=compile("retention-storage",{localStorage:{getItem:key=>map.get(key),setItem:(k,v)=>map.set(k,v)},dispatchEvent:()=>{}});
  const p={id:"p1",slug:"item",displayName:"bottle",brand:"test"};
  for(const input of [-1,0,1.2,NaN,10000000000])assert.equal(storage.saveTarget(p,input),false);
  assert.equal(storage.saveTarget(p,200000),true);
  storage.addRecentProduct(p);
  assert.equal(storage.readFavoriteProducts()[0].targetKrw,200000);
  storage.saveTarget(p,210000);
  assert.equal(storage.readFavoriteProducts().length,1);
  storage.saveTarget(p);
  assert.equal(storage.readFavoriteProducts()[0].targetKrw,undefined);
  storage.toggleFavoriteProduct(p);
  assert.equal(storage.readFavoriteProducts().length,0);
  const blocked=compile("retention-storage",{get localStorage(){throw Error("disabled");}});
  assert.equal(blocked.saveTarget(p,100),false);
  assert.deepEqual(blocked.readFavoriteProducts(),[]);
});
