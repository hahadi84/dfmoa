import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { formatObservationTime } from "../src/lib/observation-policy.mjs";
import { selectPilotPrices } from "../src/lib/pilot-prices.mjs";
import { isVerifiedProductOffer } from "../src/lib/product-offer-validation.mjs";
import { whiskyPilot } from "../src/lib/whisky-pilot.mjs";

const ids = Object.keys(whiskyPilot);
const kstDay = stamp => formatObservationTime(stamp).slice(0, 10);

export function snapshotEvidence(product, snapshot) {
  if (!snapshot || snapshot.productId !== product.id || snapshot.productSlug !== product.slug) return [];
  return Object.entries(snapshot.sources).flatMap(([storeId, source]) => {
    if (source.status !== "ok" && !(source.status === "error" && source.lastCheckedAt)) return [];
    return source.items.filter(item => item.priceBasis === "guest").map(item => ({
      storeId, id: item.id, title: item.title, brand: item.brand,
      priceEvidenceUrl: item.priceEvidenceUrl, sourceUrl: item.priceEvidenceUrl ?? item.url ?? source.searchUrl,
      krwPrice: item.priceKrw, usdPrice: item.priceUsd,
      observedAt: item.fetchedAt ?? source.fetchedAt, confirmed: source.status === "ok",
    }));
  });
}

export function evaluatePilotCheck(catalog, sample, now = Date.now()) {
  const time = Date.parse(sample.checkedAt);
  const day = kstDay(sample.checkedAt);
  const eligible = Number.isFinite(time) && time <= now;
  const products = ids.map(id => {
    const product = catalog.get(id);
    const rows = sample.products?.[id] ?? [];
    const verified = eligible && product ? rows.filter(row => isVerifiedProductOffer(product, row)) : [];
    const offers = selectPilotPrices(id, verified, time);
    const confirmedToday = offers.some(row => row.confirmed && kstDay(row.observedAt) === day);
    return { id, offers, confirmedToday };
  });
  return { day, products, qualifies: products.every(row => row.offers.length >= 2 && row.confirmedToday) };
}

export function reportPilotComparison(catalog, snapshots, directory, record, now = Date.now()) {
  const sample = { checkedAt: new Date(now).toISOString(), products: {} };
  for (const id of ids) {
    const product = catalog.get(id);
    sample.products[id] = snapshotEvidence(product, snapshots.get(product.slug));
  }
  const current = evaluatePilotCheck(catalog, sample, now);
  if (record && current.qualifies) {
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, current.day + ".json");
    // Each Korean calendar day has one complete file, including on a concurrent retry.
    const temporary = file + "." + randomUUID() + ".tmp";
    try {
      fs.writeFileSync(temporary, JSON.stringify(sample, null, 2) + "\n", "utf8");
      fs.renameSync(temporary, file);
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  }
  const days = [];
  for (const file of fs.existsSync(directory) ? fs.readdirSync(directory).sort() : []) {
    if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(file)) continue;
    const archived = JSON.parse(fs.readFileSync(path.join(directory, file), "utf8"));
    const check = evaluatePilotCheck(catalog, archived, now);
    if (check.qualifies && file === check.day + ".json") days.push(check.day);
  }
  return { current, days };
}
