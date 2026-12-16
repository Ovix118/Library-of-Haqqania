import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, verifySupabaseAdminToken } from "@/lib/admin-auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always pass through Digital Asset Links, Service Worker, and Web App Manifests without redirect
  if (
    pathname.startsWith("/.well-known/") ||
    pathname === "/sw.js" ||
    pathname === "/manifest.json" ||
    pathname === "/manifest.webmanifest"
  ) {
    return NextResponse.next();
  }

  // Apply strict no-cache / no-index headers on all /admin routes
  const applyAdminHeaders = (res: NextResponse) => {
    res.headers.set("Cache-Control", "no-store, max-age=0");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  };

  // Allow the root /admin/ entry page so librarians can sign in via AdminGate
  if (pathname === "/admin" || pathname === "/admin/") {
    return applyAdminHeaders(NextResponse.next());
  }

  // Server-side guard on all protected /admin/* sub-routes before any admin page renders
  const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const auth = await verifySupabaseAdminToken(token);

  if (!auth.ok) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/admin/";
    loginUrl.search = "";
    const redirectRes = NextResponse.redirect(loginUrl);
    if (token) {
      redirectRes.cookies.delete(ADMIN_SESSION_COOKIE);
    }
    return applyAdminHeaders(redirectRes);
  }

  return applyAdminHeaders(NextResponse.next());
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
