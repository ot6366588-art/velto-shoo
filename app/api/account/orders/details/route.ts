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
      `SELECT o.id, o.order_number, o.status, o.delivery_method, o.total_uzs,
              o.payment_status, o.cargo_weight_grams, o.cargo_billable_weight_grams,
              o.cargo_fee_uzs, o.cargo_payment_status, o.cargo_payment_receipt_url, o.created_at
       FROM orders o WHERE o.customer_id = $1 ORDER BY o.created_at DESC LIMIT 100`,
      [customerId]
    );
    const ids = result.rows.map((order: { id: string }) => order.id);
    const itemResult = ids.length ? await pool.query(
      `SELECT i.order_id, i.product_id, i.product_name, i.size_label, i.color_label, i.quantity, i.line_total_uzs,
              EXISTS(SELECT 1 FROM product_reviews r WHERE r.order_id=i.order_id AND r.product_id=i.product_id) AS has_review
       FROM order_items i WHERE i.order_id = ANY($1::uuid[]) ORDER BY i.id`,
      [ids]
    ) : { rows: [] as Array<{ order_id: string; product_id: string; product_name: string; size_label: string; color_label: string; quantity: number; line_total_uzs: number; has_review: boolean }> };
    const itemsByOrder = new Map<string, typeof itemResult.rows>();
    for (const item of itemResult.rows) {
      const list = itemsByOrder.get(item.order_id) || [];
      list.push(item);
      itemsByOrder.set(item.order_id, list);
    }
    const giftResult = await pool.query(
      `SELECT id,status,coins_spent,created_at FROM customer_gift_redemptions
       WHERE customer_id=$1 ORDER BY created_at DESC LIMIT 100`,
      [customerId]
    );
    const giftOrders = giftResult.rows.map((gift: Record<string, unknown>) => ({
      id: "gift-" + String(gift.id),
      is_gift_redemption: true,
      gift_request_id: gift.id,
      gift_status: gift.status,
      coins_spent: Number(gift.coins_spent || 1000),
      order_number: null,
      status: gift.status === "new" ? "new" : gift.status === "preparing" ? "processing" : gift.status === "sent" ? "shipped" : gift.status === "completed" ? "delivered" : "cancelled",
      delivery_method: "gift",
      total_uzs: 0,
      payment_status: "paid",
      cargo_weight_grams: 0,
      cargo_billable_weight_grams: 0,
      cargo_fee_uzs: 0,
      cargo_payment_status: "",
      cargo_payment_receipt_url: null,
      created_at: gift.created_at,
      items: []
    }));
    const orders = result.rows.map((order: Record<string, unknown>) => ({
      ...order,
      total_uzs: Number(order.total_uzs || 0),
      cargo_weight_grams: Number(order.cargo_weight_grams || 0),
      cargo_billable_weight_grams: Number(order.cargo_billable_weight_grams || 0),
      cargo_fee_uzs: Number(order.cargo_fee_uzs || 0),
      items: itemsByOrder.get(String(order.id)) || []
    }));
    return NextResponse.json({ authenticated: true, orders: [...giftOrders, ...orders].sort((a: any,b: any) => new Date(String(b.created_at)).getTime() - new Date(String(a.created_at)).getTime()) }, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" }
    });
  } catch (error) {
    console.error("Customer detailed order history lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить состав заказа и расчёт карго" }, {
      status: 500, headers: { "Cache-Control": "no-store" }
    });
  }
}
