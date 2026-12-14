// Stub. Contract: ADR-001 section 6.

export const dynamic = "force-dynamic";

/** Body {events}. 200 {accepted,duplicates}; 400 invalid or over 50; 401; 403 foreign session or studentId. */
export async function POST(request: Request): Promise<Response> {
  throw new Error("not implemented");
}
