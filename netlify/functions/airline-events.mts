import { validateFeed } from "../../src/lib/airline-event-feed.mjs";

const source = "https://raw.githubusercontent.com/hahadi84/dfmoa/main/data/content/airline-events.json";

export default async function handler(request: Request) {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(6000), redirect: "error" });
    if (!response.ok) throw Error("Unavailable airline feed");
    return Response.json(validateFeed(await response.json()), { headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": "public, s-maxage=300",
    } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export const config = { path: "/api/airline-events" };
