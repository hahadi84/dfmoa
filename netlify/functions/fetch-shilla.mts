import { fetchShillaPrices } from "../../scripts/shilla-fetcher.mjs";
import { findKnownProduct } from "../../src/lib/catalog-query";

const handler = async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json(
      {
        store: "shilla",
        query: "",
        items: [],
        fetchedAt: new Date().toISOString(),
        status: "error",
        error: "POST 요청만 지원합니다.",
      },
      { status: 405 }
    );
  }

  const payload = (await req.json().catch(() => null)) as { query?: string } | null;
  const query = payload?.query?.trim() ?? "";
  const product = findKnownProduct(query);
  const result = await fetchShillaPrices(query, { product });

  return Response.json(result, {
    headers: {
      "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=300",
    },
  });
};

export default handler;

export const config = {
  path: "/api/fetch-shilla",
};
