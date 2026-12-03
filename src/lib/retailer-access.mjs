import robotsParser from "robots-parser";
import { SITE_SERVICE_URL } from "./site-service-url.mjs";

export const retailerUserAgent = `DFMOA/1.0 (+${SITE_SERVICE_URL})`;

export function createRetailerAccessCheck(request = fetch) {
  const cache = new Map();
  async function readRules(origin) {
    const url = origin + "/robots.txt";
    const response = await request(url, {
      headers: { "user-agent": retailerUserAgent },
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("robots_unavailable");
    return robotsParser(url, await response.text());
  }
  return async function check(url) {
    const { origin } = new URL(url);
    let entry = cache.get(origin);
    if (!entry || entry.expires <= Date.now()) {
      entry = { rules: readRules(origin), expires: Date.now() + 5 * 60_000, nextRequestAt: entry?.nextRequestAt ?? 0 };
      cache.set(origin, entry);
    }
    let rules;
    try {
      rules = await entry.rules;
    } catch (error) {
      if (cache.get(origin) === entry) cache.delete(origin);
      throw error;
    }
    if (rules.isAllowed(url, "DFMOA") !== true) throw new Error("robots_or_terms_restricted");
    const delay = (rules.getCrawlDelay("DFMOA") ?? 0) * 1000;
    if (delay > 0) {
      // Reserve the slot before waiting so concurrent queries cannot start together.
      const now = Date.now();
      const start = Math.max(now, entry.nextRequestAt);
      if (start - now > 8000) throw new Error("retailer_rate_limit");
      entry.nextRequestAt = start + delay;
      if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
    }
  };
}
