import { createHash } from "node:crypto";
import { compactCatalogText, normalizeCatalogQuery } from "./catalog-text.mjs";
import { collectionRequestQuery } from "./catalog-variants";
import { demandStore, kstDay } from "./search-demand";
import type { DutyFreeSearchResult } from "./search-types";

type DemandStore = ReturnType<typeof demandStore>;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function voteForVariant(input: string, browserId: string, store: DemandStore, now = new Date()) {
  const query = collectionRequestQuery(input);
  if (!query) return false;
  const id = digest(compactCatalogText(normalizeCatalogQuery(query)));
  const voter = digest(id + "/" + browserId);
  await store.setJSON(["variant-votes", kstDay(now), id, voter].join("/"), { query }, { onlyIfNew: true });
  return true;
}

export async function collectRequestedVariant(store: DemandStore, search: (query: string) => Promise<DutyFreeSearchResult>, now = new Date()) {
  const day = kstDay(now);
  const votes = new Map<string, { key: string; voters: Set<string> }>();
  const days = await Promise.all(Array.from({ length: 7 }, (_, offset) => {
    const date = kstDay(new Date(now.getTime() - offset * 86_400_000));
    return store.list({ prefix: "variant-votes/" + date + "/" });
  }));
  for (const { blobs } of days) {
    for (const { key } of blobs) {
      const [, , id, voter] = key.split("/");
      const group = votes.get(id) ?? { key, voters: new Set<string>() };
      group.voters.add(voter);
      votes.set(id, group);
    }
  }
  const targets = [...votes].filter(([, group]) => group.voters.size >= 2)
    .sort(([a, left], [b, right]) => right.voters.size - left.voters.size || a.localeCompare(b));
  const prefix = "variant-checks/" + day + "/";
  const { blobs } = await store.list({ prefix });
  const checked = new Set(blobs.map(blob => blob.key));
  for (const [id, group] of targets) {
    if (checked.has(prefix + id)) continue;
    const vote = await store.get(group.key, { type: "json" });
    if (!vote || !collectionRequestQuery(vote.query)) continue;
    const result = await search(vote.query);
    // Candidates stay private until their exact SKU and public price are verified.
    await store.setJSON(prefix + id, {
      query: vote.query, browsers: group.voters.size, checkedAt: new Date().toISOString(),
      statuses: result.statuses, candidates: result.relatedOffers ?? [],
    }, { onlyIfNew: true });
    return id;
  }
}
