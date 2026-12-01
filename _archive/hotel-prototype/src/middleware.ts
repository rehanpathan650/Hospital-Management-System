import { NextResponse, type NextRequest } from "next/server";

/**
 * Cheap edge gate: signed-out visitors are sent to /login. Role checks happen
 * on the server in every page, action and API route (see lib/auth.ts).
 */
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has("hms_session");
  const { pathname } = req.nextUrl;
  if (!hasSession && !pathname.startsWith("/login")) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
