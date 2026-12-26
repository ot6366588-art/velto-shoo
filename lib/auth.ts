import { SignJWT, jwtVerify } from "jose";
export const SESSION_COOKIE = "velto_session";
function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(secret);
}
export async function createSession(email: string) {
  return new SignJWT({ email, role: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(secretKey());
}
export async function verifySession(token: string) {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (typeof payload.email !== "string" || payload.role !== "owner") return null;
    return payload;
  } catch { return null; }
}