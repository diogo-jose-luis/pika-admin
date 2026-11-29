import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { canAccessPath, defaultRouteForNivel } from "@/lib/permissions";
import {
  FORCE_LOGOUT_QUERY,
  SESSION_COOKIE,
  TOKEN_COOKIE,
  USER_COOKIE,
  expireSessionCookies,
  parseSessionUserCookie,
  writeSessionCookies,
} from "@/lib/session-user";

function homeForRequest(request: NextRequest): string {
  const user = parseSessionUserCookie(request.cookies.get(USER_COOKIE)?.value);
  if (!user) return "/dashboard";
  return defaultRouteForNivel(user.nivel);
}

function isPublicRideShare(pathname: string): boolean {
  return pathname === "/corrida" || pathname.startsWith("/corrida/");
}

/** Cada visita renova os 7 dias. Sem isto o cookie morre e o localStorage fica sozinho. */
function refreshSession(request: NextRequest, response: NextResponse) {
  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  const user = request.cookies.get(USER_COOKIE)?.value;
  if (request.cookies.get(SESSION_COOKIE)?.value !== "1" || !token || !user) {
    return;
  }
  writeSessionCookies(response.cookies, token, user);
}

function finish(
  response: NextResponse,
  request?: NextRequest,
  refresh = false,
) {
  response.headers.set(
    "Cache-Control",
    "private, no-cache, no-store, max-age=0, must-revalidate",
  );
  response.headers.set("CDN-Cache-Control", "no-store");
  response.headers.set("Vercel-CDN-Cache-Control", "no-store");
  if (refresh && request) refreshSession(request, response);
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicRideShare(pathname)) {
    return finish(NextResponse.next());
  }

  if (
    pathname === "/login" &&
    request.nextUrl.searchParams.get(FORCE_LOGOUT_QUERY) === "1"
  ) {
    const response = NextResponse.redirect(new URL("/login", request.url));
    expireSessionCookies(response.cookies);
    return finish(response);
  }

  const authed = request.cookies.get(SESSION_COOKIE)?.value === "1";
  const home = homeForRequest(request);

  if (pathname === "/login") {
    if (authed) {
      return finish(
        NextResponse.redirect(new URL(home, request.url)),
        request,
        true,
      );
    }
    return finish(NextResponse.next());
  }

  if (pathname === "/") {
    return finish(
      NextResponse.redirect(new URL(authed ? home : "/login", request.url)),
      request,
      authed,
    );
  }

  if (!authed) {
    return finish(NextResponse.redirect(new URL("/login", request.url)));
  }

  const user = parseSessionUserCookie(request.cookies.get(USER_COOKIE)?.value);
  if (user && !canAccessPath(user.nivel, pathname)) {
    return finish(
      NextResponse.redirect(new URL(home, request.url)),
      request,
      true,
    );
  }

  return finish(NextResponse.next(), request, true);
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:ico|png|jpg|jpeg|svg|webp|gif)).*)",
  ],
};
