import { getSession } from "@/shared/auth";
import { eventBatchSchema } from "@/shared/events";
import { ingestEvents, PipelineError } from "@/shared/pipeline";

export const dynamic = "force-dynamic";

const error = (status: number, message: string) => Response.json({ error: message }, { status });

/** 200 {accepted,duplicates}; 400 invalid or more than 50; 401; 403 foreign session or studentId. */
export async function POST(request: Request): Promise<Response> {
  const user = await getSession();
  if (!user) return error(401, "unauthorized");
  if (user.role !== "student") return error(403, "forbidden");
  const body = eventBatchSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return error(400, "invalid");
  try {
    return Response.json(await ingestEvents(user.userId, body.data.events));
  } catch (e) {
    if (e instanceof PipelineError) return error(e.code === "forbidden" ? 403 : 400, e.message);
    throw e;
  }
}
