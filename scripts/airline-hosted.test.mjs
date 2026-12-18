import test from "node:test";
import assert from "node:assert/strict";
import { collect } from "./collect-airlines.mjs";
import { mergeCollection } from "./airline-collection.mjs";
import { discover, pages, readPage, sourceUrl } from "./airline-sources.mjs";
import { inspectNotice } from "./airline-notices.mjs";

const day = "2026-12-18";
const now = Date.parse(day + "T06:15:00+09:00");
const empty = { updatedAt: "2026-12-15T00:00:00.000Z", events: [] };
const ke = "https://www.koreanair.com/contents/promotion/list/2026/test1";
const jeju = "https://www.jejuair.net/ko/event/eventDetail.do?eventNo=0000000001";
const trinity = "https://www.trinityairways.com/app/promotion/event/retrieve/A-_b%3D%3D/being/n?langCode=ko-KR&regionCode=KR";
const peach = "https://www.flypeach.com/kr/um/specials/int_shorttrip";
const list = {
  korean: '<kc-image-card_1><kc-img_1 src="/promotion/list/2026/12/img/test1_small.jpg"></kc-img_1>일반석 운임</kc-image-card_1>',
  jeju: "[결제 행사](" + jeju + ") [결제 중복](" + jeju + ") [결제 외부](https://example.org/other)",
  trinity: '<a data-addinfo="A+/b==">지역 할인 쿠폰</a>',
  peach: "[특가](" + peach + ")",
};
// Synthetic abbreviated examples, not copies of the airline pages.
const details = {
  korean: "노선 인천 출발 서울행 편도/왕복 구매일 2026년 12월 12일(토) ~ 2026년 12월 31일(목) 출발일 2027년 1월 1일 ~ 2027년 2월 2일 일반석 쿠폰 발급 홈페이지 회원 마일리지 다구간 공동운항편 제외",
  jeju: "이벤트 상세 **프로모션 기간** ·2026.12.14~12.31 탑승 기간 ·2026.12.14 ~ 2027.03.27 제주항공 공식 앱 토스페이 결제 즉시 할인 3만원 이상 결제 선착순",
  trinity: "우리 동네 할인 사용 기간 26.12.10 – 26.12.23 탑승 기간 26.12.10 – 27.02.28 일부 기간 제외 국내선 15만원 이상 결제 시 5,000원 부산·광주 출발 국제선 40만원 이상 결제 시 20,000원 부산·제주 출발 쿠폰 홈페이지 선착순",
  peach: "인천ー오사카 왕복 특별 운임 대상 항공편 판매기간 2026년11월5일10:00～2027년1월15일23:59(KST) 탑승기간 2026년12월5일～2027년1월18일 위탁수하물 별도",
};

test("official index patterns are deduplicated and a redirect or error page cannot confirm a date", () => {
  for (const [carrier, url] of Object.entries({ korean: ke, jeju, trinity, peach })) {
    assert.deepEqual(discover(carrier, list[carrier]), [url]);
    const data = { url: sourceUrl(carrier, url), finalUrl: url, content: details[carrier], httpStatus: 200 };
    assert.equal(readPage(carrier, url, {code: 200, data}).text, details[carrier]);
    for (const fields of [{finalUrl: pages[carrier]}, {httpStatus: 403}, {title: "JEJUAIR ERROR OCCURED"}, {content: ""}]) {
      assert.throws(() => readPage(carrier, url, {code: 200, data:{...data, ...fields}}));
    }
    assert.throws(() => sourceUrl(carrier, url + "?extra=anything"));
    assert.equal(inspectNotice(carrier, url, { text: "공지 제목만 표시" }, null, day), null);
  }
});

test("one verified detail per carrier is imported and linked by source even without a desktop", async () => {
  const pagesWithTerms = async (carrier,url) => ({ text: pages[carrier] === url ? list[carrier] : details[carrier] });
  const { batch } = await collect(empty, pagesWithTerms, now);
  assert.equal(batch.entries.length, 4);
  const next = mergeCollection(empty, batch, now);
  assert.deepEqual(next.events.find(e=>e.airline === "korean").period, ["2026-12-12","2026-12-31"]);
  assert.deepEqual(next.events.find(e=>e.airline === "jeju").travel, ["2026-12-14","2027-03-27"]);
  assert.deepEqual(next.events.find(e=>e.airline === "trinity").period, ["2026-12-10","2026-12-23"]);
  assert.deepEqual(next.events.find(e=>e.airline === "peach").period, ["2026-11-05","2027-01-15"]);
  const repeated = await collect(next, pagesWithTerms, now);
  assert.equal(mergeCollection(next, repeated.batch, now), next);
  const tomorrow = now + 86400000;
  const partial = await collect(next, async (carrier,url) => {
    if (pages[carrier] === url || carrier === "korean") throw Error("timeout");
    if (carrier === "jeju") return { text: "이벤트 상세만 표시" };
    if (carrier === "trinity") return { text: "해당 이벤트는 종료되었습니다." };
    return { text: details.peach };
  }, tomorrow);
  const refreshed = mergeCollection(next, partial.batch, tomorrow);
  assert.equal(refreshed.events.length, 3);
  assert.equal(refreshed.events.find(e=>e.airline === "jeju").checked, day);
  assert.equal(refreshed.events.find(e=>e.airline === "korean").checked, day);
  assert.equal(refreshed.events.find(e=>e.airline === "peach").checked, "2026-12-19");
  const failure = await collect(next, async () => { throw Error("blocked"); }, tomorrow);
  assert.throws(() => mergeCollection(next, failure.batch, tomorrow), /No official notices/);
});

test("a new rate or travel period cannot silently re-confirm a reviewed coupon", () => {
  const existing = {id:"korean-okayama-dec26", airline:"korean", url:ke, title:"인천 출발 오카야마행 운임 10% 할인", target:"세이버",
    period:["2026-12-12","2026-12-31"], travel:["2027-01-01","2027-02-02"]};
  const text = details.korean.replace("서울행", "오카야마행") + " 스탠다드 세이버 운임의 10% 할인";
  const match = body => inspectNotice("korean", ke, {text:body}, existing, day);
  assert.equal(match(text).unchanged, existing.id);
  assert.equal(match(text.replace("10%", "5%")), null);
  assert.equal(match(text.replace("2월 2일", "2월 3일")), null);
  assert.equal(match(text.replace("오카야마행", "오사카행")), null);
});

test("empty list and client-rendered shells get one fresh read, but access errors are left alone", async () => {
  const requests = [];
  const { batch } = await collect(empty, async (carrier, url, retry = false) => {
    requests.push([carrier, retry]);
    if (carrier !== "korean") throw Error("unavailable");
    if (!retry) return { text: "공지를 불러오는 중" };
    return { text: url === pages.korean ? list.korean : details.korean };
  }, now);
  assert.equal(batch.entries.length, 1);
  assert.deepEqual(requests.filter(([id]) => id === "korean").map(([,retry]) => retry), [false,true,false,true]);
  assert.equal(requests.filter(([id]) => id !== "korean").length, 3);
});
