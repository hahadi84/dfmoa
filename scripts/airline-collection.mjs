import { readFile, rename, writeFile, appendFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { carriers, koreanDay, lastVisibleTime, validateFeed } from "../src/lib/airline-event-feed.mjs";

const file = new URL("../data/content/airline-events.json", import.meta.url);
const read = async path => JSON.parse((await readFile(path, "utf8")).replace(/^\uFEFF/, ""));

// Input is a delta from the scheduled check of public official notices.
// A missing search hit is neither a new verification nor a withdrawal.
export function mergeCollection(previous, batch, now = Date.now()) {
  validateFeed(previous, now);
  const today = koreanDay(now);
  if (batch?.day !== today || Date.parse(previous.updatedAt) > now
      || ![batch.entries, batch.unchanged, batch.closed].every(Array.isArray)
      || Object.keys(batch).length !== 4) throw Error("Expected today's collection with entries, unchanged and closed");
  const changed = new Set();
  const events = new Map(previous.events.map(e => [e.id, e]));
  function mark(id) {
    if (changed.has(id)) throw Error("Conflicting operations for " + id);
    changed.add(id);
  }
  for (const id of batch.closed) {
    mark(id);
    if (!events.delete(id)) throw Error("Unknown withdrawal " + id);
  }
  for (const id of batch.unchanged) {
    mark(id);
    const item = events.get(id);
    if (!item) throw Error("Unknown notice " + id);
    events.set(id, { ...item, checked: today });
  }
  for (const entry of batch.entries) {
    mark(entry.id);
    const existing = events.get(entry.id);
    if (Object.hasOwn(entry, "checked") || (existing && existing.url !== entry.url)) {
      throw Error("Unexpected date or changed notice identity " + entry.id);
    }
    events.set(entry.id, { ...entry, checked: today });
  }
  if (!changed.size) throw Error("No official notices confirmed, previous file left untouched");
  const updatedAt = new Date(now).toISOString();
  const result = validateFeed({ updatedAt, events: [...events.values()] }, now);
  result.events = result.events.filter(e => e.period[1] >= today);
  if (JSON.stringify(result.events) === JSON.stringify(previous.events)) return previous;
  return result;
}

export function audit(feed, now = Date.now()) {
  validateFeed(feed, now);
  const today = koreanDay(now);
  return carriers.map(carrier => {
    const notices = feed.events.filter(e => e.airline === carrier && e.period[1] >= today);
    const confirmed = notices.filter(e => e.checked === today).length;
    const visible = notices.filter(e => e.period[0] <= today && lastVisibleTime(e) > now).length;
    return { carrier, confirmed, visible, pending: notices.length - confirmed };
  });
}

export async function applyBatch(previous, batch, save) {
  const feed = mergeCollection(previous, batch);
  if (save && feed !== previous) {
    const tmp = new URL(file.href + "." + process.pid + ".tmp");
    try {
      await writeFile(tmp, JSON.stringify(feed, null, 2) + "\n", { flag: "wx" });
      await rename(tmp, file);
    } finally {
      await rm(tmp, { force: true });
    }
  }
  return feed;
}

async function main() {
  const [mode, path] = process.argv.slice(2);
  const previous = await read(file);
  let feed = previous;
  if (mode === "--apply" || mode === "--dry-run") {
    feed = await applyBatch(previous, await read(path), mode === "--apply");
  } else if (mode !== "--audit") throw Error("Use --audit, --dry-run FILE or --apply FILE");
  const rows = audit(feed);
  console.log("Airline notices", feed.updatedAt);
  console.table(rows);
  if (process.env.GITHUB_STEP_SUMMARY && mode === "--audit") {
    const table = rows.map(r => [r.carrier, r.confirmed, r.visible, r.pending].join(" | ")).join("\n");
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      "\n### 항공사 행사 검증 " + koreanDay(Date.now()) + " (KST)\n\n항공사 | 오늘 확인 | 노출 | 재확인 대기\n---|---:|---:|---:\n" + table + "\n");
    if (Date.now() - Date.parse(feed.updatedAt) >= 48 * 3600000) {
      console.log("::warning::No new airline verification for 48 hours. Check the scheduled official notice review.");
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
