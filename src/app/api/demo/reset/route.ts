// Stub. Contract: ADR-001 section 6.

export const dynamic = "force-dynamic";

/** 200 {ms,seed:42}; 403 unless DEMO_MODE=true. */
export async function POST(request: Request): Promise<Response> {
  throw new Error("not implemented");
}
