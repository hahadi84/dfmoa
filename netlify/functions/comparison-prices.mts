import { comparisonData } from "../../src/lib/comparison-data";

const source = "https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/content/comparison-prices.json";

export default async function handler(request: Request) {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error("No price feed");
    return Response.json(comparisonData(await response.json()), { headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": "public, s-maxage=60",
    } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const config = { path: "/api/comparison-prices" };
