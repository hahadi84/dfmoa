import fs from "node:fs";
import path from "node:path";

// Publish the small set of price observations together so the comparison page
// can refresh after a daily collection without a network request for every SKU.
export function writeComparisonData() {
  const directory = "data/prices";
  const demand = JSON.parse(fs.readFileSync("data/search-demand.json", "utf8"));
  const snapshots = [];
  for (const file of fs.readdirSync(directory).filter(name => /^p\d+\.json$/.test(name)).sort()) {
    const snapshot = JSON.parse(fs.readFileSync(path.join(directory, file), "utf8"));
    const sources = {};
    for (const [store, source] of Object.entries(snapshot.sources)) {
      if (!source.items?.length) {
        // Never let a manual price reappear over a newer inventory observation.
        if (["sold_out", "stock_unverified"].includes(source.error)) {
          sources[store] = { store, items: [], status: "error", error: source.error, fetchedAt: source.fetchedAt };
        }
        continue;
      }
      const { items, status, fetchedAt, lastCheckedAt } = source;
      sources[store] = { items, status, fetchedAt, lastCheckedAt, store };
    }
    const { productId, productSlug, productImage } = snapshot;
    if (productImage || Object.keys(sources).length) snapshots.push({ productId, productSlug, productImage, sources });
  }
  const data = ["{", '  "demand": ' + JSON.stringify(demand) + ",", '  "snapshots": [',
    snapshots.map(row => "    " + JSON.stringify(row)).join(",\n"), "  ]", "}", ""];
  fs.writeFileSync("data/content/comparison-prices.json", data.join("\n"));
}
