import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId } from "@/lib/customer-auth";
import { getProductImagesBucket } from "@/lib/product-images";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const customerId = getCustomerId(request);
  if (!customerId) return NextResponse.json({ error: "Войдите в аккаунт, чтобы оставить отзыв" }, { status: 401 });

  try {
    const { id: orderId } = await params;
    if (!uuidPattern.test(orderId)) return NextResponse.json({ error: "Некорректный заказ" }, { status: 400 });

    const body = await request.json();
    const productId = String(body.productId || "");
    const rating = Number(body.rating);
    const reviewText = String(body.reviewText || "").trim().slice(0, 1200);
    const imageUrl = String(body.imageUrl || "");

    if (!uuidPattern.test(productId)) return NextResponse.json({ error: "Не удалось определить товар" }, { status: 400 });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: "Оценка должна быть от 1 до 5 звёзд" }, { status: 400 });
    if (reviewText.length < 3) return NextResponse.json({ error: "Напишите отзыв минимум из 3 символов" }, { status: 400 });
    if (imageUrl && (!imageUrl.startsWith("/api/images/") || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(imageUrl.slice("/api/images/".length)))) return NextResponse.json({ error: "Некорректная фотография отзыва" }, { status: 400 });
    if (imageUrl) {
      const imageKey = imageUrl.slice("/api/images/".length);
      const image = await getProductImagesBucket().get(imageKey);
      if (!image) return NextResponse.json({ error: "Фотография отзыва не найдена. Загрузите её ещё раз." }, { status: 400 });
    }

    const order = await pool.query(
      "SELECT id FROM orders WHERE id=$1 AND customer_id=$2 AND status='delivered' LIMIT 1",
      [orderId, customerId]
    );
    if (!order.rowCount) return NextResponse.json({ error: "Оставить отзыв можно только на полученный заказ" }, { status: 403 });

    const purchased = await pool.query(
      "SELECT 1 FROM order_items WHERE order_id=$1 AND product_id=$2 LIMIT 1",
      [orderId, productId]
    );
    if (!purchased.rowCount) return NextResponse.json({ error: "Этот товар не входит в выбранный заказ" }, { status: 403 });

    const inserted = await pool.query(
      `WITH new_review AS (
         INSERT INTO product_reviews (product_id, order_id, customer_phone, rating, review_text, image_url)
         SELECT $1, o.id, o.phone, $3, $4, $5 FROM orders o WHERE o.id=$2
         ON CONFLICT (order_id, product_id) DO NOTHING
         RETURNING id, rating, review_text, image_url, created_at
       ), awarded AS (
         INSERT INTO customer_vlt_ledger (customer_id, amount, reason, review_id)
         SELECT $6, 100, 'Отзыв о полученном товаре', id FROM new_review
         RETURNING amount
       )
       SELECT new_review.*, COALESCE((SELECT amount FROM awarded),0) AS vlt_awarded
       FROM new_review`,
      [productId, orderId, rating, reviewText, imageUrl, customerId]
    );
    if (!inserted.rowCount) return NextResponse.json({ error: "Вы уже оставили отзыв на этот товар по данному заказу" }, { status: 409 });

    return NextResponse.json({ ok: true, review: inserted.rows[0], vltAwarded: 100 }, { status: 201 });
  } catch (error) {
    console.error("Customer order product review failed", error);
    return NextResponse.json({ error: "Не удалось сохранить отзыв" }, { status: 500 });
  }
}
