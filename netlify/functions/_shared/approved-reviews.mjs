import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import bundled from "../../../data/official-store-checks.json" with { type: "json" };
import scheduled from "../../../data/content/comparison-prices.json" with { type: "json" };
import { checkedLedger } from "../../../src/lib/review-policy.mjs";

const source = "https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/official-store-checks.json";
const key = "approved-v1.json";

// Hash only the flat public observation records, never an HTTP timestamp.
export function revision(rows) {
  const canonical = rows.map(row => Object.keys(row).sort().map(key => [key, row[key]]));
  return rows.length + "-" + createHash("sha256").update(JSON.stringify(canonical)).digest("hex").slice(0, 16);
}

async function remote() {
  const res = await fetch(source, { signal: AbortSignal.timeout(5000), redirect: "error" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

// The JSON file on main is the approval boundary. Blobs only caches a complete,
// verified copy for both functions. There is no public write endpoint.
export function createReader({ download = remote, baseline = bundled, reuseMs = 30_000 } = {}) {
  let last = baseline;
  let pending;
  let refreshAt = 0;
  async function load(products, store) {
    // Reuse the raw file for a short burst of requests, but always honor a
    // newer approved copy already verified by the other handler.
    const request = store && Date.now() < refreshAt ? null : download().catch(() => null);
    let saved;
    let storedVersion;
    let degraded = false;
    try {
      saved = await store?.getWithMetadata(key, { type: "json" });
      if (saved) {
        if (saved.data.length >= last.length) last = checkedLedger(saved.data, last, products);
        else checkedLedger(last, saved.data, products);
        storedVersion = revision(saved.data);
      }
    } catch {
      console.warn("Approved price cache could not be verified");
      degraded = true;
    }
    let next;
    try {
      next = request ? checkedLedger(await request, last, products) : last;
    } catch {
      return { rows: last, fallback: true, storedVersion };
    }

    if (store && !degraded && next.length > (saved?.data.length ?? 0)) {
      try {
        const result = await store.setJSON(key, next, saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true });
        if (!result.modified) {
          // Another request published first. Do not race it with a second write.
          const winner = await store.getWithMetadata(key, { type: "json" });
          next = checkedLedger(winner?.data, last, products);
          storedVersion = revision(next);
          degraded = true;
        }
      } catch {
        console.warn("Approved price cache update unavailable");
        degraded = true;
      }
    }
    last = next;
    if (store && request && !degraded) refreshAt = Date.now() + reuseMs;
    return { rows: last, fallback: degraded, storedVersion };
  }
  return async (products, store) => {
    pending ??= load(products, store).finally(() => { pending = undefined; });
    const { rows, fallback, storedVersion } = await pending;
    const version = revision(rows);
    return { rows, fallback, version, stored: storedVersion === version };
  };
}

const read = createReader();

export async function approvedReviews(products, context) {
  // Never open the production store from a local build, test or deploy preview.
  const production = context?.deploy?.context === "production";
  if (!production) return read(products);
  let store;
  try {
    store = getStore({ name: "approved-price-reviews", consistency: "strong" });
  } catch {
    console.warn("Shared approval cache unavailable");
    return { ...await read(products), fallback: true };
  }
  return read(products, store);
}

// A GitHub outage can affect both downloads. Reapply the verified reviews to
// the previous scheduled observations instead of reverting to old HTML prices.
const observations = new Map();
export async function readScheduled(url, productId = "") {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (productId && response.status === 404) {
      observations.delete(productId);
      return { data: null, fallback: false };
    }
    if (!response.ok) throw new Error("No scheduled observations");
    const data = await response.json();
    if (productId ? data?.productId !== productId || !data.sources ||
        Array.isArray(data.sources) || typeof data.sources !== "object" ||
        !Object.values(data.sources).every(source => Array.isArray(source?.items))
      : !Array.isArray(data?.snapshots) || !Array.isArray(data?.demand?.products))
      throw new Error("Invalid scheduled observations");
    observations.set(productId, data);
    return { data, fallback: false };
  } catch {
    const data = observations.get(productId) ?? (productId
      ? scheduled.snapshots.find(item => item.productId === productId) ?? null : scheduled);
    return { data, fallback: true };
  }
}

export function reviewHeaders({ version, fallback, stored }) {
  return {
    "Cache-Control": "no-store",
    "Netlify-CDN-Cache-Control": "no-store",
    "X-Review-Version": version,
    // A successful write or an identical GitHub download is not a read-back.
    ...(stored ? { "X-Review-Stored-Version": version } : {}),
    "X-Review-Fallback": fallback ? "1" : "0",
  };
}
