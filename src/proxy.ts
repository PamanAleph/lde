import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, verifySession } from "@/shared/auth/cookie";

/** Role guard for the route groups. Queries and actions check again. */
export async function proxy(request: NextRequest) {
  const role = request.nextUrl.pathname.split("/")[1];
  const session = await verifySession(request.cookies.get(COOKIE_NAME)?.value);
  if (session?.role === role) return NextResponse.next();
  return NextResponse.redirect(new URL("/demo?denied=1", request.url));
}

export const config = {
  matcher: ["/student/:path*", "/mentor/:path*", "/author/:path*", "/admin/:path*"],
};
