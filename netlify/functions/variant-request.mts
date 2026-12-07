import { demandStore } from "../../src/lib/search-demand";
import { voteForVariant } from "../../src/lib/variant-demand";

export default async function handler(req: Request, context: { deploy: { context: string } }) {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (req.headers.get("origin") !== new URL(req.url).origin) return new Response(null, { status: 403 });
  const body = await req.text();
  if (body.length > 1024) return new Response(null, { status: 413 });
  let data;
  try { data = JSON.parse(body); } catch { return new Response(null, { status: 400 }); }
  if (typeof data?.query !== "string" || typeof data?.browserId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.browserId)) {
    return new Response(null, { status: 400 });
  }
  try {
    const accepted = await voteForVariant(data.query, data.browserId, demandStore(context.deploy.context === "production"));
    return new Response(null, { status: accepted ? 204 : 422 });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export const config = { path: "/api/variant-request", method: "POST", rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ["ip", "domain"] } };
