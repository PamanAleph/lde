import { timingSafeEqual } from "node:crypto";
import { activeRuleVersion, deleteExpiredGuests, recompute } from "@/shared/pipeline";

export const dynamic = "force-dynamic";

function authorized(given: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !given) return false;
  const [a, b] = [Buffer.from(given), Buffer.from(secret)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Header x-cron-secret. 200 {sessions,signals,ms}; 401. Also removes guests older than 24 h. */
export async function POST(request: Request): Promise<Response> {
  if (!authorized(request.headers.get("x-cron-secret"))) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  await deleteExpiredGuests(24);
  return Response.json(await recompute((await activeRuleVersion()).id));
}
