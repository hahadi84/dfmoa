import { readFile, appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { carriers, koreanDay, validateFeed } from "../src/lib/airline-event-feed.mjs";
import { applyBatch, mergeCollection } from "./airline-collection.mjs";
import { discover, pages, reader } from "./airline-sources.mjs";
import { inspectNotice } from "./airline-notices.mjs";

export async function collect(previous, fetchPage, now = Date.now()) {
  validateFeed(previous, now);
  const day = koreanDay(now);
  const batch = { day, entries: [], unchanged: [], closed: [] };
  const reports = await Promise.all(carriers.map(async carrier => {
    const report = { carrier, links: 0, confirmed: 0, added: 0, closed: 0, pending: 0, skipped: 0, errors: [] };
    const known = new Map(previous.events.filter(e => e.airline === carrier).map(e => [e.url, e]));
    // Some sites render the navigation shell before the promotion data. Retry
    // only incomplete pages, once, with a fresh read. Do not retry access errors.
    let retries = 3;
    const retry = () => retries-- > 0;
    let links = [];
    try {
      const list = await fetchPage(carrier, pages[carrier]);
      links = discover(carrier, list.text);
      if (!links.length && retry()) {
        const fresh = await fetchPage(carrier, pages[carrier], true);
        links = discover(carrier, fresh.text);
      }
      report.links = links.length;
      if (!links.length) report.errors.push("empty list");
    } catch (error) {
      report.errors.push("list " + error.message);
    }
    // The public lists may only show page one. Always visit the unexpired deep links too.
    const current = [...known.values()].filter(e => e.period[1] >= day).sort((a,b) => a.checked.localeCompare(b.checked));
    const leads = links.filter(url => !known.has(url)).slice(0, 6);
    const urls = [...current.slice(0, 16).map(e => e.url), ...leads];
    report.pending = Math.max(0, current.length - 16);
    for (const url of urls) {
      const item = known.get(url);
      try {
        const page = await fetchPage(carrier, url);
        let result = inspectNotice(carrier, url, page, item, day);
        if (!result && (item || !/20\d\d[.년-]\s?\d/.test(page.text)) && retry()) {
          const fresh = await fetchPage(carrier, url, true);
          result = inspectNotice(carrier, url, fresh, item, day);
        }
        if (!result) {
          if (item) {
            report.pending++;
            report.errors.push(item.id + " terms not confirmed");
          }
          else report.skipped++;
          continue;
        }
        if (result.closed) {
          batch.closed.push(result.closed);
          report.closed++;
        } else if (result.unchanged) {
          batch.unchanged.push(result.unchanged);
          report.confirmed++;
        } else {
          // Isolate malformed candidates before assembling the atomic update.
          mergeCollection(previous, { day, entries: [result.entry], unchanged: [], closed: [] }, now);
          batch.entries.push(result.entry);
          if (item) report.confirmed++;
          else report.added++;
        }
      } catch (error) {
        if (item) report.pending++;
        report.errors.push((item?.id || "candidate") + " " + error.message);
      }
    }
    return report;
  }));
  batch.entries.sort((a,b) => a.id.localeCompare(b.id));
  return { batch, reports };
}

async function main() {
  const previous = JSON.parse(await readFile(new URL("../data/content/airline-events.json", import.meta.url), "utf8"));
  const { batch, reports } = await collect(previous, reader());
  const lines = ["### 항공사 공식 공지 수집 " + batch.day + " (KST)", "",
    "항공사 | 발견 링크 | 기존 확인 | 신규 | 종료 | 재확인 대기 | 조건 미확정 | 오류",
    "---|---:|---:|---:|---:|---:|---:|---:"];
  for (const r of reports) {
    const row = [r.carrier, r.links, r.confirmed, r.added, r.closed, r.pending, r.skipped, r.errors.length].join(" | ");
    console.log("Airline result", row);
    lines.push(row);
    if (r.pending || r.errors.length) console.warn("::warning::" + r.carrier + " pending=" + r.pending + " " +
      r.errors.slice(0, 3).join(", ").replace(/[\r\n%]/g, " ").slice(0, 230));
  }
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  if (!batch.entries.length && !batch.unchanged.length && !batch.closed.length) {
    throw Error("No confirmed airline notices. Kept previous data and dates.");
  }
  const updated = await applyBatch(previous, batch, process.argv.includes("--apply"));
  console.log("Checked notices", batch.unchanged.length, "parsed", batch.entries.length, "stored total", updated.events.length);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
