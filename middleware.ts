import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
export async function middleware(request: NextRequest) {
  const token = request.cookies.get("velto_session")?.value;
  const secret = process.env.AUTH_SECRET;
  let valid = false;
  if (token && secret && secret.length >= 32) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
      valid = typeof payload.email === "string" && payload.role === "owner";
    } catch { valid = false; }
  }
  if (valid) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}
export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };