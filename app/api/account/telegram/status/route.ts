import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { pool } from "@/lib/db";
import { setCustomerCookie } from "@/lib/customer-auth";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return NextResponse.json({ error: "Invalid link token" }, { status: 400 });
  try {
    const hash = createHash("sha256").update(token).digest("hex");
    const r = await pool.query("SELECT customer_id,used_at,expires_at FROM telegram_link_tokens WHERE token_hash=$1 LIMIT 1", [hash]);
    if (!r.rowCount) return NextResponse.json({ status: "not_found" }, { status: 404 });
    if (new Date(r.rows[0].expires_at).getTime() < Date.now()) return NextResponse.json({ status: "expired" }, { status: 410 });
    if (!r.rows[0].used_at || !r.rows[0].customer_id) return NextResponse.json({ status: "pending" });
    const response = NextResponse.json({ status: "connected" });
    setCustomerCookie(response, r.rows[0].customer_id);
    return response;
  } catch (error) {
    console.error("Telegram link status failed", error);
    return NextResponse.json({ error: "Не удалось проверить подключение" }, { status: 500 });
  }
}
