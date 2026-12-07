import { searchDutyFreeOffersLite } from "../../src/lib/live-search-lite";
import { demandStore } from "../../src/lib/search-demand";
import { collectRequestedVariant } from "../../src/lib/variant-demand";
import type { DutyFreeSearchResult } from "../../src/lib/search-types";

// Leave time for Blobs writes if individual retailers outlast the scheduled invocation.
async function searchWithinBudget(query: string) {
  let progress: DutyFreeSearchResult | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const budget = new Promise<DutyFreeSearchResult>((resolve, reject) => {
      timer = setTimeout(() => progress ? resolve(progress) : reject(new Error("No retailer responded in time")), 17_000);
    });
    return await Promise.race([budget, searchDutyFreeOffersLite(query, {
      bypassCache: true, onProgress: partial => { progress = partial; },
    })]);
  } finally { clearTimeout(timer); }
}

export default async function handler(_req: Request, context: { deploy: { context: string } }) {
  await collectRequestedVariant(demandStore(context.deploy.context === "production"), searchWithinBudget);
  return new Response(null, { status: 204 });
}

// 07:10, 07:25 and 07:40 in Korea. Each run looks up the next outstanding target.
export const config = { schedule: "10,25,40 22 * * *" };
