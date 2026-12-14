import { getMentorFeed } from "@/features/mentor/server/feed";
import { feedQuerySchema } from "@/features/mentor/schema";
import { getSession } from "@/shared/auth";

export const dynamic = "force-dynamic";

/** Query since=ISO. 200 FeedResponse; 400; 401; 403. */
export async function GET(request: Request): Promise<Response> {
  const user = await getSession();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (user.role !== "mentor") return Response.json({ error: "forbidden" }, { status: 403 });
  const query = feedQuerySchema.safeParse({ since: new URL(request.url).searchParams.get("since") });
  if (!query.success) return Response.json({ error: "invalid" }, { status: 400 });
  return Response.json(await getMentorFeed(query.data.since));
}
