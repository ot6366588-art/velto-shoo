import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId } from "@/lib/customer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) return NextResponse.json({ authenticated: false, orders: [] }, { headers: { "Cache-Control": "no-store" } });

  try {
    const result = await pool.query(
      `SELECT
         o.id, o.order_number, o.status, o.delivery_method, o.total_uzs,
         o.payment_status, o.cargo_weight_grams, o.cargo_billable_weight_grams,
         o.cargo_fee_uzs, o.cargo_payment_status, o.cargo_payment_receipt_url,
         o.created_at
       FROM orders o
       WHERE o.customer_id = $1
       ORDER BY o.created_at DESC
       LIMIT 100`,
      [customerId]
    );

    const ids = result.rows.map((order: { id: string }) => order.id);
    const itemResult = ids.length
      ? await pool.query(
          `SELECT order_id, product_name, size_label, color_label, quantity, line_total_uzs
           FROM order_items
           WHERE order_id = ANY($1::uuid[])
           ORDER BY id`,
          [ids]
        )
      : { rows: [] as Array<{ order_id: string; product_name: string; size_label: string; color_label: string; quantity: number; line_total_uzs: number }> };

    const itemsByOrder = new Map<string, typeof itemResult.rows>();
    for (const item of itemResult.rows) {
      const list = itemsByOrder.get(item.order_id) || [];
      list.push(item);
      itemsByOrder.set(item.order_id, list);
    }

    const orders = result.rows.map((order: Record<string, unknown>) => ({
      ...order,
      total_uzs: Number(order.total_uzs || 0),
      cargo_weight_grams: Number(order.cargo_weight_grams || 0),
      cargo_billable_weight_grams: Number(order.cargo_billable_weight_grams || 0),
      cargo_fee_uzs: Number(order.cargo_fee_uzs || 0),
      items: itemsByOrder.get(String(order.id)) || []
    }));

    return NextResponse.json({ authenticated: true, orders }, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" }
    });
  } catch (error) {
    console.error("Customer detailed order history lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить состав заказа и расчёт карго" }, {
      status: 500,
      headers: { "Cache-Control": "no-store" }
    });
  }
}
