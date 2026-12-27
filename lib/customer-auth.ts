import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const COOKIE = "velto_customer";
function secret() {
  const value = process.env.VELTO_CUSTOMER_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("VELTO_CUSTOMER_SESSION_SECRET must be at least 32 characters");
  return value;
}
function signature(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export function createCustomerSession(customerId: string) {
  const payload = Buffer.from(JSON.stringify({ sub: customerId, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 })).toString("base64url");
  return payload + "." + signature(payload);
}
export function getCustomerId(request: NextRequest): string | null {
  try {
    const value = request.cookies.get(COOKIE)?.value || "";
    const [payload, supplied] = value.split(".");
    if (!payload || !supplied) return null;
    const expected = signature(payload);
    const a = Buffer.from(supplied), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return typeof data.sub === "string" && data.exp > Date.now() ? data.sub : null;
  } catch { return null; }
}
export function setCustomerCookie(response: NextResponse, customerId: string) {
  response.cookies.set(COOKIE, createCustomerSession(customerId), {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30
  });
}
export function clearCustomerCookie(response: NextResponse) {
  response.cookies.set(COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
