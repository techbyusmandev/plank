import { NextResponse } from 'next/server';

// Cheap first gate: send visitors without a session cookie to the login page.
// The API remains the real authority; an expired cookie is handled client-side.
export function middleware(req) {
  if (!req.cookies.has('token')) return NextResponse.redirect(new URL('/login', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/boards/:path*'] };
