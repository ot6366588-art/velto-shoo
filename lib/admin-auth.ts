import { createHmac, timingSafeEqual } from "node:crypto";
const COOKIE_TTL = 60 * 60 * 24 * 7;
function signature(expires: string) {
  const secret = (process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET);
  if (!secret) return "";
  return createHmac("sha256", secret).update("velto-admin:" + expires).digest("hex");
}
export function createAdminSession() {
  const expires = String(Math.floor(Date.now() / 1000) + COOKIE_TTL);
  return expires + "." + signature(expires);
}
export function isAdminSession(token?: string) {
  if (!token || !(process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET)) return false;
  const [expires, supplied] = token.split(".");
  if (!expires || !supplied || !/^\d+$/.test(expires) || Number(expires) < Math.floor(Date.now() / 1000)) return false;
  const expected = signature(expires);
  if (supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}
export const adminCookieOptions = {
  httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const,
  path: "/", maxAge: COOKIE_TTL
};