import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId } from "@/lib/customer-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) return NextResponse.json({ authenticated: false, orders: [] });

  try {
    const result = await pool.query(
      `SELECT
         o.id,
         o.order_number,
         o.status,
         o.delivery_method,
         o.total_uzs,
         o.payment_status,
         o.cargo_weight_grams, o.cargo_fee_uzs, o.cargo_payment_status, o.cargo_payment_receipt_url, o.cargo_billable_weight_grams,
         o.created_at,
         COALESCE(
           json_agg(
             json_build_object(
               'product_name', i.product_name,
               'size_label', i.size_label,
               'color_label', i.color_label,
               'quantity', i.quantity,
               'line_total_uzs', i.line_total_uzs
             )
             ORDER BY i.id
           ) FILTER (WHERE i.id IS NOT NULL),
           '[]'::json
         ) AS items
       FROM orders o
       LEFT JOIN order_items i ON i.order_id = o.id
       WHERE o.customer_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT 100`,
      [customerId]
    );

    return NextResponse.json({ authenticated: true, orders: result.rows });
  } catch (error) {
    console.error("Customer order history lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить историю заказов" }, { status: 500 });
  }
}
