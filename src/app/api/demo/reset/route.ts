import { resetToSeed } from "@/shared/pipeline";
import { DEFAULT_SEED } from "@/shared/seed";

export const dynamic = "force-dynamic";

/** 200 {ms,seed:42}; 403 unless DEMO_MODE=true or when called from another site. */
export async function POST(request: Request): Promise<Response> {
  const site = request.headers.get("sec-fetch-site");
  if (process.env.DEMO_MODE !== "true" || site === "cross-site") {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  const { ms } = await resetToSeed(DEFAULT_SEED);
  return Response.json({ ms, seed: DEFAULT_SEED });
}
