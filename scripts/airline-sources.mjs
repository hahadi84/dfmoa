import { load } from "cheerio";
import { setTimeout as wait } from "node:timers/promises";
import { isNotice } from "../src/lib/airline-event-feed.mjs";

const region = "?langCode=ko-KR&regionCode=KR";
const koreanList = "https://www.koreanair.com/contents/promotion/list";
const trinityBase = "https://www.trinityairways.com/app/promotion/event/";
export const pages = {
  korean: koreanList + "?hc=kr&hl=ko",
  jeju: "https://www.jejuair.net/ko/event/event.do",
  trinity: trinityBase + "being" + region,
  peach: "https://www.flypeach.com/kr",
};

// Only public, allowlisted promotion pages. Never send account, booking or repository data.
export function sourceUrl(carrier, url) {
  if (url === pages[carrier]) return url;
  if (!isNotice(carrier, url)) throw Error("unrecognised notice");
  return carrier === "korean" ? url + "?hc=kr&hl=ko" : url;
}

export function readPage(carrier, url, result) {
  const expected = sourceUrl(carrier, url);
  const data = result?.data;
  const canonical = value => {
    const parsed = new URL(value);
    if (carrier === "korean") {
      parsed.searchParams.delete("hc");
      parsed.searchParams.delete("hl");
    }
    return parsed.href.replaceAll("%3D", "=").replace(/\?$/, "");
  };
  if (result?.code !== 200 || data?.httpStatus !== 200 ||
      canonical(data.url) !== canonical(expected) || canonical(data.finalUrl || data.url) !== canonical(expected)) {
    throw Error("unavailable or redirected notice");
  }
  const text = data.html || data.content;
  if (typeof text !== "string" || !text.trim() || /JEJUAIR ERROR|page cannot be found|access denied|페이지에 오류/i.test(data.title + text.slice(0, 300))) {
    throw Error("missing public content");
  }
  return { text, title: data.title || "" };
}

export function reader(request = fetch) {
  let next = 0;
  let limited = false;
  return async (carrier, url, retry = false) => {
    const target = sourceUrl(carrier, url);
    const start = Math.max(next, Date.now());
    next = start + 3650; // Under the unauthenticated 20 requests per minute.
    await wait(start - Date.now());
    if (limited) throw Error("reader limit");
    const list = pages[carrier] === url;
    const defaultRender = list && carrier === "korean" && !retry;
    const ready = carrier === "korean" ? "main, article, iframe, .contents, .event-wrap"
      : carrier === "jeju" ? "main img:not([src*=loading])" : null;
    const res = await request("https://r.jina.ai/" + target, {
      signal: AbortSignal.timeout(retry ? 53000 : 40000), redirect: "error",
      headers: {
        Accept: "application/json", "X-Robots-Txt": "DFMOA", "User-Agent": "DFMOA/1.0 (+https://www.dfmoa.com)",
        ...(!defaultRender ? { "X-Cache-Tolerance": retry ? "0" : "300", "X-Timeout": retry ? "42" : "25" } : {}),
        ...(retry || carrier === "jeju" ? { "X-Locale": "ko-KR" } : {}),
        ...(!list && ready ? { "X-Wait-For-Selector": ready } : {}),
        ...(list && ["korean", "trinity"].includes(carrier) ? { "X-Return-Format": "html" } : {}),
      },
    });
    if (res.status === 429) limited = true;
    if (!res.ok) throw Error("reader HTTP " + res.status);
    return readPage(carrier, url, await res.json());
  };
}

// List items are leads only. The detail page must independently identify the promotion and its dates.
export function discover(carrier, text) {
  const links = new Set();
  function add(url) {
    if (isNotice(carrier, url)) links.add(url);
  }
  if (carrier === "korean") {
    const $ = load(text);
    $("kc-image-card_1").each((_, card) => {
      if (!/항공권|일반석|운임/.test($(card).text())) return;
      const src = $(card).find("kc-img_1[src]").attr("src") || "";
      const slug = src.match(/\/promotion\/list\/(20\d\d)\/.*\/([a-z0-9_-]+)_small\.jpg$/i);
      if (slug) add(koreanList + "/" + slug[1] + "/" + slug[2]);
    });
  } else if (carrier === "trinity") {
    const $ = load(text);
    $("a[data-addinfo]").each((_, card) => {
      if (!/할인|쿠폰|특가|면세|혜택|수하물/.test($(card).text())) return;
      const key = $(card).attr("data-addinfo").replaceAll("/", "_").replaceAll("+", "-").replaceAll("=", "%3D");
      add(trinityBase + "retrieve/" + key + "/being/n" + region);
    });
  }
  for (const line of text.split("\n")) {
    if (carrier === "peach" && !/specials\/|campaign\/|특가|할인|세일/.test(line)) continue;
    if (carrier === "jeju" && !/결제|면세|항공운임|수하물|캐시백|페이|카드|항공권/.test(line)) continue;
    for (const hit of line.matchAll(/\]\((https:\/\/[^\s)]+)\)/g)) add(hit[1]);
  }
  return [...links];
}
