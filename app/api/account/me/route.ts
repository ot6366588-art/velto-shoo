import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId, clearCustomerCookie } from "@/lib/customer-auth";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const id = getCustomerId(request);
  if (!id) return NextResponse.json({ authenticated: false });
  try {
    const r = await pool.query("SELECT id,full_name,phone,telegram_username FROM customers WHERE id=$1 AND telegram_chat_id IS NOT NULL", [id]);
    if (!r.rowCount) { const response=NextResponse.json({authenticated:false}); clearCustomerCookie(response); return response; }
    return NextResponse.json({ authenticated: true, customer: r.rows[0] });
  } catch (error) {
    console.error("Customer account lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить аккаунт" }, { status: 500 });
  }
}
