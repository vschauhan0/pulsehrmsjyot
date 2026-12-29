import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "pulsehr_session";
const PUBLIC_PATHS = ["/login"];

/**
 * Edge middleware: a fast first gate that sends visitors without a session cookie to
 * the login page. It does NOT authorize anything — every page and API route validates
 * the session against the database and checks the user's role on the server.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = Boolean(req.cookies.get(COOKIE)?.value);

  if (pathname.startsWith("/api/")) {
    if (!hasSession && !pathname.startsWith("/api/auth/login") && pathname !== "/api/health") {
      return NextResponse.json(
        { success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } },
        { status: 401 },
      );
    }
    return NextResponse.next();
  }

  if (!hasSession && !PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)"],
};
