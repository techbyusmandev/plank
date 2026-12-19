import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req) {
  if (!req.cookies.has("token")) {
    return NextResponse.redirect(
      new URL("/login", req.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/boards/:path*"],
  runtime: "nodejs",
};