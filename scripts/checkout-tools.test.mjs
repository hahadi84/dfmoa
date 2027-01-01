import test from "node:test";
import assert from "node:assert/strict";
import { compareCheckoutAmounts } from "../src/lib/checkout-comparison.mjs";
import { comparePacks, discountedTotal, initialPacks, japanTotal } from "../src/lib/checkout-tools.mjs";

const japan = { yen: "￥１８，０００", rate: "930", fee: "1.50%" };
const coupon = { base: "₩198,000", percent: true, coupon: "10", cap: "15000", points: "2,000원", card: "1000" };
const pack = (price, size, count = "1") => ({ price, size, count });

test("per-100-yen conversion rounds once in KRW and can participate in a tie", () => {
  const { total } = japanTotal(japan);
  assert.equal(total, 169911);
  assert.deepEqual(compareCheckoutAmounts(["172000", "", "", "", "169911", String(total)]).result,
    { lowest: 169911, winners: [4, 5], gaps: [{ index: 0, gap: 2089 }] });
  assert.equal(japanTotal({ yen: "18,000円", rate: "1,000.01", fee: "" }).total, 180002);
  assert.equal(japanTotal({ yen: "1", rate: "950", fee: "0" }).total, 10);
  assert.equal(japanTotal({ yen: "15", rate: "909.99", fee: "4" }).total, 142);
});

test("the largest cheaper yen total includes the fee and excludes ties after rounding", () => {
  assert.equal(japanTotal(japan,172000).yenLimit,18221);
  for (const [rate,fee,target] of [["930","1.5",172000],["950","",10],["912.55","2.12",85413],["100.01","0",9101]]) {
    const draft = {yen:"1",rate,fee};
    const limit = japanTotal(draft,target).yenLimit;
    if (!limit) { assert.equal(target,10); continue; }
    assert.ok(japanTotal({...draft,yen:String(limit)}).total < target);
    assert.ok(japanTotal({...draft,yen:String(limit+1)}).total >= target);
  }
});

test("incomplete, malformed or out-of-range conversions never give a price", () => {
  assert.equal(japanTotal({ yen:"",rate:"",fee:"" }).started,false);
  for (const partial of [{yen:""}, {rate:""}, {rate:"0"}, {rate:"935.555"}, {yen:"18,00"}, {yen:"18.1"},
    {yen:"₩1500"}, {yen:"1e4"}, {yen:"-10"}, {yen:"99999999999"}, {yen:"1000 20"}, {fee:"-3"},
    {fee:"100.1"}, {fee:"%"}, {fee:"1.2.3"}, {rate:"0.01",yen:"1"}, {yen:"9999999999"}]) {
    assert.equal(japanTotal({...japan,...partial}).total,null,JSON.stringify(partial));
  }
});

test("a percentage coupon is floored and capped before subtracting points and card savings once", () => {
  assert.deepEqual(discountedTotal(coupon).result,{ total:180000, applied:15000, saved:18000, points:2000, card:1000 });
  assert.equal(discountedTotal({...coupon, base:"198009",cap:""}).result.applied,19800);
  assert.equal(discountedTotal({...coupon, base:"10500",coupon:"8.75"}).result.applied,918);
  assert.equal(discountedTotal({...coupon,percent:false,coupon:"20,000"}).result.total,175000);
  assert.equal(discountedTotal(coupon,true).result.total,197000);
  assert.equal(discountedTotal({...coupon,coupon:"0",cap:"",points:"",card:"0"}).result.total,198000);
});

test("invalid benefits and nonpositive totals block copying", () => {
  for(const partial of [{base:""}, {base:"0"}, {coupon:"100.01"}, {cap:"-1"}, {cap:"0"}, {points:"750.1"},
    {points:"250000"}, {card:"181000"}, {card:"$20"}, {percent:false,coupon:"10%"}]){
    assert.equal(discountedTotal({...coupon,...partial}).result,null,JSON.stringify(partial));
  }
});

test("only explicit mass and volume units preset the calculator", () => {
  assert.deepEqual(initialPacks("50ml").a,pack("","50"));
  assert.equal(initialPacks("15.5 g").unit,"g");
  for(const name of ["40mm","Black","30일분","100ml x 2","50ml+10ml",""]) {
    assert.equal(initialPacks(name).unit,"each");
  }
});

test("a higher total can have the lower unit price. Equivalent packs use actual totals", () => {
  const { result } = comparePacks({unit:"ml",a:pack("168000","50"),b:pack("235000","100")});
  assert.equal(result.winner,"B");
  assert.equal(result.difference,10100);
  assert.deepEqual(result.common,{copies:2,smaller:"A",quantity:100,difference:101000});
  assert.deepEqual(result.rows,[{amount:50,unitPrice:33600},{amount:100,unitPrice:23500}]);
  const duo=comparePacks({unit:"ml",a:pack("350000","100","2"),b:pack("195000","100")});
  assert.deepEqual(duo.result.common,{copies:2,smaller:"B",quantity:200,difference:40000});
});

test("equal ratios, decimals, fractional pack ratios and per-item comparisons", () => {
  const same=comparePacks({unit:"g",a:pack("5000","2.5","2"),b:pack("7500","7.5")});
  assert.equal(same.result.winner,null);
  assert.equal(same.result.common,null);
  const each=comparePacks({unit:"each",a:pack("28000","","3"),b:pack("10000","","1")});
  assert.equal(each.result.common.difference,2000);
  assert.equal(each.result.basis,1);
  assert.equal(comparePacks({unit:"g",a:pack("10000","5000"),b:pack("10001","5000")}).result.winner,"A");
});

test("malformed size or count never produces a unit winner", () => {
  for(const a of [pack("","10"),pack("-102","2"),pack("100","1","0"),pack("100","2","1.5"),
    pack("300","0"),pack("100",""),pack("100","2.123"),pack("200","2","1000")]){
    assert.equal(comparePacks({unit:"ml",a,b:pack("100","20")}).result,null);
  }
});
