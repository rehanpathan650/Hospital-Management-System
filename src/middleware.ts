import { NextResponse, type NextRequest } from "next/server";

/**
 * Edge gate:
 *  - attaches an x-request-id (kept from a trusted proxy if present) for log correlation
 *  - sends signed-out visitors to /login (role and record checks run server-side in every
 *    page, action and API route — see lib/auth.ts)
 *  - the waiting-room display and health check are public and carry no patient data
 */
const PUBLIC = ["/login", "/welcome", "/features", "/security", "/pricing", "/display", "/h", "/api/h", "/api/health"];
const COOKIES = ["__Host-hms_session", "hms_session"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const incoming = req.headers.get("x-request-id");
  const rid = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  const headers = new Headers(req.headers);
  headers.set("x-request-id", rid);
  headers.set("x-pathname", pathname);

  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"));
  const signedIn = COOKIES.some((c) => req.cookies.has(c));
  // Visitors who are not signed in see the product page at the root address.
  const landing = pathname === "/" && !signedIn;
  if (!isPublic && !signedIn && !landing) {
    if (pathname.startsWith("/api/")) {
      const res = NextResponse.json({ error: "Not signed in" }, { status: 401 });
      res.headers.set("x-request-id", rid);
      return res;
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    const res = NextResponse.redirect(url);
    res.headers.set("x-request-id", rid);
    return res;
  }
  // Content Security Policy with a per-request nonce: only our own scripts run; no framing, plugins or foreign connections.
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = landing
    ? NextResponse.rewrite(new URL("/welcome", req.url), { request: { headers } })
    : NextResponse.next({ request: { headers } });
  res.headers.set("x-request-id", rid);
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

// Static public assets (e.g. the login illustration) bypass the session gate.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"] };
