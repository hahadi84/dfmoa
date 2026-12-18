import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { carriers, types, koreanDay, lastVisibleTime, validateFeed } from "../src/lib/airline-event-feed.mjs";
import { routes, hasPublishedFare, FLIGHTS_PATH } from "../src/lib/japan-flights.ts";

const host = "https://www.dfmoa.com";
const output = process.env.FLIGHT_QA_DIR || "flight-live";
const release = process.env.EXPECT_RELEASE_SHA;
const names = { korean: "대한항공", jeju: "제주항공", trinity: "트리니티항공", peach: "피치항공" };
const won = amount => amount.toLocaleString("ko-KR") + "원";
const fare = route => won(route.amount) + (route.kind === "outbound" ? "부터" : "");
const date = day => day.replaceAll("-", ". ");
function period(range) {
  if (!range) return "공식 안내에서 확인";
  const [a, b] = range;
  return (a + " ~ " + (a.slice(0, 4) === b.slice(0, 4) ? b.slice(5) : b)).replaceAll("-", ".");
}

async function poll(path, check, minutes) {
  const end = Date.now() + minutes * 60000;
  for (;;) {
    try {
      const response = await fetch(host + path, { signal: AbortSignal.timeout(14000) });
      assert.equal(response.status, 200, path);
      await check(response);
      return;
    } catch (error) {
      if (Date.now() >= end) throw error;
      console.log("재확인 대기", path, error.message.slice(0, 120));
      await delay(20000);
    }
  }
}

async function latest() {
  if (release) {
    assert.match(release, /^[a-f0-9]{40}$/);
    await poll("/flight-deals/revision.txt?ref=" + release,
      async r => assert.equal((await r.text()).trim(), release), 14);
    console.log("운영 공개 확인", release);
  }
  execFileSync("git", ["fetch", "--quiet", "origin", "main:refs/remotes/origin/main"]);
  const raw = execFileSync("git", ["show", "origin/main:data/content/airline-events.json"], { encoding: "utf8" });
  const feed = validateFeed(JSON.parse(raw));
  await poll("/api/airline-events", async r => assert.deepEqual(await r.json(), feed), release ? 10 : 0);
  return feed;
}

async function checkEvents(page, events) {
  const panel = page.locator("#airline-events");
  const cards = panel.locator("article:visible");
  await page.waitForFunction(n => document.querySelectorAll("#airline-events article").length === n, events.length);
  const shown = await cards.evaluateAll(list => list.map(el => ({
    carrier: el.querySelector("strong").textContent,
    type: el.querySelector("span").textContent,
    checked: el.querySelector("time").dateTime,
    displayed: el.querySelector("time").textContent,
    title: el.querySelector("h3").textContent,
    target: el.querySelector(":scope > p").textContent,
    dates: Array.from(el.querySelectorAll("dd"), dd => dd.textContent),
    conditions: el.querySelector("details p").textContent,
    url: el.querySelector("a").getAttribute("href"),
  })));
  assert.deepEqual(shown, events.map(e => ({
    carrier: names[e.airline], type: e.type, checked: e.checked,
    displayed: e.checked.replaceAll("-", ".") + " 확인", title: e.title, target: e.target,
    dates: [period(e.period), period(e.travel)], conditions: e.conditions, url: e.url,
  })));
  if (!events.length) {
    await panel.getByText("현재 기간이 확인된 행사가 없습니다.", { exact: false }).waitFor();
    return;
  }
  await cards.first().locator("summary").click();
  await cards.first().locator("details p").waitFor();
  await cards.first().locator("summary").click();
  for (const [label, choices, prop] of [["항공사", carriers, "airline"], ["혜택 유형", types, "type"]]) {
    const filter = panel.getByLabel(label, { exact: true });
    for (const key of [...choices, ""]) {
      await filter.selectOption(key);
      const wanted = events.filter(e => !key || e[prop] === key).map(e => e.title);
      assert.deepEqual(await cards.locator("h3").allTextContents(), wanted, label + " " + key);
    }
  }
}

async function checkRoute(page, code) {
  const route = routes[code];
  const link = page.locator('main a[href*="route=' + code + '"]');
  await link.getByText(fare(route), { exact: true }).waitFor();
  await link.click();
  await page.waitForURL(host + FLIGHTS_PATH + "?route=" + code + "#flight-cost");
  const card = page.locator("main article").filter({ has: page.locator("h2", { hasText: code }) });
  await card.getByText(fare(route), { exact: true }).waitFor();
  for (const part of [date(route.checked), route.label, route.detail])
    assert.ok((await card.innerText()).includes(part), part);
  assert.equal(await card.locator("a").getAttribute("href"), route.source);
  const oneWay = route.kind === "outbound";
  const label = oneWay ? "항공권 A 출국 항공료 원" : "항공권 A 왕복 항공료 원";
  await page.waitForFunction(([label, price]) =>
    document.querySelector('input[aria-label="' + label + '"]')?.value.replaceAll(",", "") === price,
  [label, String(route.amount)]);
  const total = page.locator('section[aria-label="항공권 A"]').getByText("A 총액", { exact: true }).locator("..").locator("strong");
  const bag = page.getByLabel("항공권 A 귀국편 수하물 원", { exact: true });
  await bag.fill("20000");
  if (oneWay) {
    const back = page.getByLabel("항공권 A 귀국 항공료 원", { exact: true });
    assert.equal(await back.inputValue(), "");
    assert.equal(await total.innerText(), "입력 대기");
    await back.fill("100000");
  }
  assert.equal(await total.innerText(), won(route.amount + 20000 + (oneWay ? 100000 : 0)));
  return { code, fare: fare(route), basis: route.label, checked: route.checked, testTotal: await total.innerText() };
}

async function verify(browser, width, feed, events) {
  const mobile = width < 600;
  const context = await browser.newContext({ viewport: { width, height: mobile ? 844 : 950 },
    locale: "ko-KR", timezoneId: "Asia/Seoul", isMobile: mobile, hasTouch: mobile });
  // Keep live first-party HTML, JS and API calls intact. Don't count synthetic visits as ad traffic.
  await context.route("**/*", r => new URL(r.request().url()).origin === host ? r.continue() : r.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const capture = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: join(output, name + "-" + width + ".png"), animations: "disabled" });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector("main").scrollWidth <= innerWidth),
      name + " 가로 넘침 " + width);
  };
  try {
    const response = await page.goto(host + "/", { waitUntil: "domcontentloaded" });
    assert.equal(response.status(), 200);
    const entry = page.locator('a[href="/flight-deals"]:visible');
    await entry.first().waitFor();
    assert.equal(await entry.count(), 1);
    await capture("home");
    const box = await entry.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1 && box.y >= 0 && box.y + box.height < page.viewportSize().height);
    const [api] = await Promise.all([page.waitForResponse(host + "/api/airline-events"), entry.click()]);
    assert.equal(api.status(), 200);
    assert.deepEqual(await api.json(), feed);
    assert.equal(new URL(page.url()).pathname, "/flight-deals");
    const codes = Object.keys(routes);
    for (const code of codes) {
      const route = routes[code];
      assert.ok(hasPublishedFare(code, Date.now()), code + " 운임 기간 만료");
      const link = page.locator('main a[href*="route=' + code + '"]');
      await link.getByText(fare(route), { exact: true }).waitFor();
      const text = await link.innerText();
      for (const part of [route.city, route.airport, route.carrier, route.label, date(route.checked)])
        assert.ok(text.includes(part), code + " " + part);
    }
    await capture("board");
    await page.locator('main a[href="#airline-events"]').click();
    await page.waitForURL("**/flight-deals#airline-events");
    await page.waitForFunction(() => {
      const top = document.querySelector("#airline-title").getBoundingClientRect().top;
      return top >= 0 && top < innerHeight / 2;
    });
    await page.locator("#airline-events").evaluate(el => el.scrollIntoView({ behavior: "instant" }));
    await capture("events");
    await checkEvents(page, events);
    const fares = [];
    for (const code of codes) {
      if (fares.length) await page.goto(host + "/flight-deals", { waitUntil: "domcontentloaded" });
      fares.push(await checkRoute(page, code));
      await capture(code);
    }
    assert.deepEqual(errors, []);
    return { width, events: events.length, fares };
  } catch (error) {
    await page.screenshot({ path: join(output, "failure-" + width + ".png") }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

await mkdir(output, { recursive: true });
const feed = await latest();
const now = Date.now(), day = koreanDay(now);
const events = feed.events.filter(e => e.checked <= day && e.period[0] <= day && now < lastVisibleTime(e))
  .sort((a, b) => a.period[1].localeCompare(b.period[1]));
const counts = Object.fromEntries(carriers.map(id => [names[id], events.filter(e => e.airline === id).length]));
const result = { release, day, updatedAt: feed.updatedAt, collected: feed.events.length, visible: events.length, counts, screens: [] };
console.log(result);
const browser = await chromium.launch({ channel: process.env.GITHUB_ACTIONS ? undefined : "chrome" });
try {
  for (const width of [1440, 390]) {
    try {
      const screen = await verify(browser, width, feed, events);
      console.log(screen);
      result.screens.push(screen);
    } catch (error) {
      console.error(width, error);
      result.screens.push({ width, error: error.message });
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
  await writeFile(join(output, "result.json"), JSON.stringify(result, null, 2));
}
const expected = process.env.EXPECT_DAY || day;
const collected = koreanDay(Date.parse(feed.updatedAt));
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    "## [면세모아 항공권 특가](https://www.dfmoa.com/flight-deals)",
    release ? "운영 공개 확인 " + release : "배포 전후 점검 절차 시험",
    "수집 시각 " + new Date(feed.updatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) + " KST",
    collected === expected ? "당일 수집본과 운영 API 일치" : "수집 지연 · " + expected + " 수집본 확인 필요",
    "전체 " + feed.events.length + "건 중 노출 대상 " + events.length + "건",
    Object.entries(counts).map(([name, n]) => name + " " + n + "건").join(" · "),
    ...result.screens.map(s => s.width + "px " + (s.error ? "점검 실패 · 로그 확인 필요" :
      "이벤트 " + s.events + "건 일치 · 필터와 수하물 계산 정상 · " +
      s.fares.map(r => [r.code, r.basis, r.fare, r.checked].join(" ")).join(" · "))),
    "화면 캡처와 상세 결과는 실행 첨부 파일에 저장됩니다.",
  ];
  await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n\n") + "\n");
}
assert.equal(collected, expected, "최신 수집일 확인 필요");
