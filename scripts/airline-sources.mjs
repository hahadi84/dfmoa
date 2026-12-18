import { load } from "cheerio";
import { readFile } from "node:fs/promises";
import { createRetailerAccessCheck, retailerUserAgent } from "../src/lib/retailer-access.mjs";
import { validateFeed } from "../src/lib/airline-event-feed.mjs";

const pages = {
  korean: "https://www.koreanair.com/contents/promotion/list",
  jeju: "https://www.jejuair.net/ko/event/event.do",
  trinity: "https://www.trinityairways.com/app/promotion/event/list",
  peach: "https://www.flypeach.com/kr",
};

const feed = validateFeed(JSON.parse(await readFile("data/content/airline-events.json","utf8")));
const access = createRetailerAccessCheck();
async function inspect(url, id) {
  await access(url);
  const res = await fetch(url, {
    headers: { "user-agent": retailerUserAgent, "accept-language": "ko-KR,ko;q=0.9" },
    signal: AbortSignal.timeout(12500), redirect: "manual",
  });
  if (!res.ok) {
    console.log(id, res.status);
    return;
  }
  const $ = load(await res.text());
  $("script,style,noscript,header,footer").remove();
  const content = $("body").text().replace(/\s+/g," ");
  const links = $("a[href]").filter((_,a)=>/event|promotion|specials/i.test($(a).attr("href"))).length;
  console.log(id, res.status, JSON.stringify($("title").text().trim().slice(0,65)), "links", links, "chars",content.length,
    "dated", (content.match(/20\d\d[년.-]\s?\d/g)||[]).length,
    "labels", content.match(/구매일|탑승기간|출발일|할인 기간|판매기간|운임의|쿠폰 할인|진행 기간|종료된 이벤트/g)?.slice(0,9));
}
await Promise.all(Object.entries(pages).map(async ([carrier, url]) => {
  try {
    await inspect(url, carrier);
    const event = feed.events.find(e=>e.airline === carrier);
    if (event) {
      await new Promise(resolve=>setTimeout(resolve,1500));
      await inspect(event.url, event.id);
    }
  } catch (error) {
    console.log(carrier, error.message);
  }
}));
