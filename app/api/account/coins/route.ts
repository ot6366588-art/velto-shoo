import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId } from "@/lib/customer-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) return NextResponse.json({ authenticated: false, balance: 0, ledger: [] });
  try {
    const result = await pool.query(
      `SELECT COALESCE(SUM(amount),0)::int AS balance,
              COUNT(*) FILTER (WHERE amount > 0)::int AS earned_reviews
       FROM customer_vlt_ledger WHERE customer_id=$1`,
      [customerId]
    );
    const ledger = await pool.query(
      `SELECT amount, reason, created_at FROM customer_vlt_ledger
       WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 30`,
      [customerId]
    );
    return NextResponse.json({
      authenticated: true,
      balance: Math.max(0, Number(result.rows[0]?.balance || 0)),
      earnedReviews: Number(result.rows[0]?.earned_reviews || 0),
      ledger: ledger.rows,
      thresholds: { promo: 500, gift: 1000 }
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    console.error("VELTO COIN lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить VELTO COIN" }, { status: 500 });
  }
}
