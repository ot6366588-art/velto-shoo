import { NextRequest, NextResponse } from "next/server";
import { createAdminSession, adminCookieOptions } from "@/lib/admin-auth";
import { timingSafeEqual } from "node:crypto";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured || !(process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET)) {
    return NextResponse.json({ error: "Admin login is not configured" }, { status: 503 });
  }
  let password = "";
  try { password = String((await request.json()).password ?? ""); } catch {}
  const a = Buffer.from(password);
  const b = Buffer.from(configured);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Неверный пароль" }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set("velto_admin", createAdminSession(), adminCookieOptions);
  return response;
}
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("velto_admin", "", { ...adminCookieOptions, maxAge: 0 });
  return response;
}