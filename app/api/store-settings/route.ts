import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await pool.query(
      "SELECT key,value FROM store_settings WHERE key = ANY($1::text[])",
      [["store", "delivery", "payment"]]
    );
    const values = Object.fromEntries(result.rows.map((row) => [row.key, row.value]));
    const payment = values.payment && typeof values.payment === "object" ? values.payment : {};
    return NextResponse.json({
      store: values.store || {},
      delivery: { ...(values.delivery || {}), autoRatePer100g: Number(values.delivery?.autoRatePer100g ?? 11000), airRatePer100g: Number(values.delivery?.airRatePer100g ?? 14000) },
      payment: {
        cardNumber: String(payment.cardNumber || ""),
        recipient: String(payment.recipient || ""),
        note: String(payment.note || ""),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Public checkout settings lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить настройки оплаты" }, { status: 500 });
  }
}
