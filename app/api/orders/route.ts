import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
type OrderItem = { productId: number; name: string; size: string; quantity: number; unitPrice: number; mode: "PREORDER" | "IN_STOCK" };
export async function POST(request: NextRequest) {
  try {
    if (!process.env.DATABASE_URL) return NextResponse.json({ error: "Order service is not configured" }, { status: 503 });
    const body = await request.json();
    const customerName = String(body.customerName ?? "").trim().slice(0, 100);
    const phone = String(body.phone ?? "").trim().slice(0, 40);
    const delivery = body.delivery === "auto" ? "auto" : "air";
    const comment = String(body.comment ?? "").trim().slice(0, 1000);
    const promo = String(body.promo ?? "").trim().slice(0, 40);
    const items = body.items as OrderItem[];
    if (!customerName || !phone || !Array.isArray(items) || items.length < 1 || items.length > 30) {
      return NextResponse.json({ error: "Invalid order details" }, { status: 400 });
    }
    const valid = items.every((item) => Number.isInteger(item.productId) && typeof item.name === "string" && typeof item.size === "string" && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 20 && Number.isFinite(item.unitPrice) && item.unitPrice > 0 && ["PREORDER", "IN_STOCK"].includes(item.mode));
    if (!valid) return NextResponse.json({ error: "Invalid order items" }, { status: 400 });
    const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const orderId = randomUUID();
    const orderNumber = "VL-" + Date.now().toString().slice(-7);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "INSERT INTO orders (id, order_number, customer_name, phone, delivery_method, comment, promo_code, items, total_amount, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'NEW')",
        [orderId, orderNumber, customerName, phone, delivery, comment, promo, JSON.stringify(items), total]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
    if (botToken && adminChatId) {
      const lines = items.map((item) => "• " + item.name + " / " + item.size + " × " + item.quantity).join("\n");
      const message = "🛍 НОВЫЙ ЗАКАЗ " + orderNumber + "\n\nКлиент: " + customerName + "\nТелефон: " + phone + "\nДоставка: " + (delivery === "air" ? "Авиа" : "Авто") + "\n\n" + lines + "\n\nСумма товаров: " + total.toLocaleString("ru-RU") + " сум\nКомментарий: " + (comment || "—");
      try {
        await fetch("https://api.telegram.org/bot" + botToken + "/sendMessage", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: adminChatId, text: message })
        });
      } catch (error) { console.error("Telegram notification failed", error); }
    }
    return NextResponse.json({ ok: true, orderId, orderNumber }, { status: 201 });
  } catch (error) {
    console.error("Order creation failed", error);
    return NextResponse.json({ error: "Could not create order" }, { status: 500 });
  }
}