import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const productId = new URL(request.url).searchParams.get("productId") || "";
  if (!uuidPattern.test(productId)) return NextResponse.json({ error: "Укажи корректный товар" }, { status: 400 });
  try {
    const result = await pool.query(
      `SELECT r.id, r.rating, r.review_text, r.image_url, r.created_at, p.name AS product_name,
              COALESCE(NULLIF(c.telegram_username, ''), NULLIF(c.full_name, ''), NULLIF(o.customer_name, ''), 'Покупатель') AS author_name
       FROM product_reviews r
       JOIN products p ON p.id = r.product_id
       JOIN orders o ON o.id = r.order_id
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE r.product_id = $1
       ORDER BY r.created_at DESC LIMIT 50`,
      [productId]
    );
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error("Public reviews GET failed", error);
    return NextResponse.json({ error: "Не удалось загрузить отзывы" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const orderNumber = Number(body.orderNumber);
    const phone = String(body.phone ?? "").trim().slice(0, 40);
    const productId = String(body.productId ?? "");
    const rating = Number(body.rating);
    const reviewText = String(body.reviewText ?? "").trim().slice(0, 1200);
    if (!Number.isSafeInteger(orderNumber) || orderNumber <= 0 || !phone || !uuidPattern.test(productId)) {
      return NextResponse.json({ error: "Проверь номер заказа, телефон и товар" }, { status: 400 });
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "Оценка должна быть от 1 до 5 звёзд" }, { status: 400 });
    }
    if (reviewText.length < 3) return NextResponse.json({ error: "Напиши отзыв хотя бы из 3 символов" }, { status: 400 });

    const order = await pool.query(
      `SELECT o.id, o.status
       FROM orders o
       JOIN order_items i ON i.order_id = o.id
       WHERE o.order_number = $1
         AND regexp_replace(o.phone, '\\D', '', 'g') = regexp_replace($2, '\\D', '', 'g')
         AND i.product_id = $3
       LIMIT 1`,
      [orderNumber, phone, productId]
    );
    if (!order.rowCount) return NextResponse.json({ error: "Не нашли этот товар в заказе. Проверь номер, телефон и товар." }, { status: 404 });
    if (order.rows[0].status !== "delivered") {
      return NextResponse.json({ error: "Оставить отзыв можно только после доставки заказа" }, { status: 409 });
    }

    const inserted = await pool.query(
      `INSERT INTO product_reviews (product_id, order_id, customer_phone, rating, review_text)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (order_id, product_id) DO NOTHING
       RETURNING id, rating, review_text, created_at`,
      [productId, order.rows[0].id, phone, rating, reviewText]
    );
    if (!inserted.rowCount) return NextResponse.json({ error: "Вы уже оставили отзыв на этот товар по данному заказу" }, { status: 409 });
    return NextResponse.json({ ok: true, review: inserted.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Review creation failed", error);
    return NextResponse.json({ error: "Не удалось сохранить отзыв" }, { status: 500 });
  }
}
