// Stub. Contract: ADR-001 section 6.

export const dynamic = "force-dynamic";

/** Header x-cron-secret. 200 {sessions,signals,ms}; 401. */
export async function POST(request: Request): Promise<Response> {
  throw new Error("not implemented");
}
