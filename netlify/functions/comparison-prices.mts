import { comparisonData } from "../../src/lib/comparison-data";
import { products } from "../../src/lib/site-data";
import { approvedReviews, readScheduled, reviewHeaders } from "./_shared/approved-reviews.mjs";

const source = "https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/content/comparison-prices.json";

export default async function handler(request: Request, context?: { deploy: { context: string } }) {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
  try {
    const [response, reviews] = await Promise.all([
      readScheduled(source),
      approvedReviews(products, context),
    ]);
    const data = comparisonData(response.data, reviews.rows);
    const fallback = reviews.fallback || response.fallback;
    return Response.json({ ...data, reviewVersion: reviews.version }, { headers: reviewHeaders({ ...reviews, fallback }) });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const config = { path: "/api/comparison-prices" };
