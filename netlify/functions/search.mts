import { recordPriceHistory } from "../../src/lib/price-history";
import { searchDutyFreeOffersLite } from "../../src/lib/live-search-lite";
import { createEmptyHistorySummary, type DutyFreeSearchResult } from "../../src/lib/search-types";
import { Buffer } from "node:buffer";

function decodeSearchQueryPayload(value: string | null) {
  if (!value) {
    return "";
  }

  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    return Buffer.from(padded, "base64").toString("utf8").trim();
  } catch {
    return "";
  }
}

function getSearchQuery(url: URL) {
  const decodedPayload = decodeSearchQueryPayload(url.searchParams.get("qe"));

  if (decodedPayload) {
    return decodedPayload;
  }

  return url.searchParams.get("q")?.trim() ?? "";
}

function getProductId(url: URL) {
  return url.searchParams.get("pid")?.trim() || undefined;
}

const handler = async (req: Request) => {
  const url = new URL(req.url);
  const query = getSearchQuery(url);
  const productId = getProductId(url);
  const getHistory = (result: DutyFreeSearchResult) => recordPriceHistory(result, {
    subject: productId
      ? {
          type: "product",
          key: productId,
          label: query,
        }
      : undefined,
  }).catch(() => createEmptyHistorySummary());

  if (url.searchParams.get("stream") === "1") {
    let cancelled = false;
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        function send(result: DutyFreeSearchResult, done: boolean, history = createEmptyHistorySummary()) {
          if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify({ result: { ...result, history }, done }) + "\n"));
        }
        try {
          const result = await searchDutyFreeOffersLite(query, { onProgress: partial => send(partial, false) });
          send(result, true, await getHistory(result));
          if (!cancelled) controller.close();
        } catch (error) {
          if (!cancelled) controller.error(error);
        }
      },
      cancel() { cancelled = true; },
    });
    return new Response(body, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
  }

  const result = await searchDutyFreeOffersLite(query);
  const history = await getHistory(result);
  return Response.json(
    {
      ...result,
      history,
    },
    {
    headers: {
      "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=300",
    },
    }
  );
};

export default handler;

export const config = {
  path: "/api/search",
};
