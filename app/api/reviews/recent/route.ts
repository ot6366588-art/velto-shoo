import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  try {
    const [reviews, summary] = await Promise.all([
      pool.query(
        `SELECT r.id, r.rating, r.review_text, r.image_url, r.created_at,
                p.name AS product_name,
                COALESCE(NULLIF(c.telegram_username, ''), NULLIF(c.full_name, ''), NULLIF(o.customer_name, ''), 'Покупатель') AS author_name,
                COALESCE(NULLIF(p.image_url, ''), p.gallery->>0, '') AS product_image_url
         FROM product_reviews r
         JOIN products p ON p.id = r.product_id
         JOIN orders o ON o.id = r.order_id
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE p.is_active = true AND p.is_published = true
         ORDER BY r.created_at DESC
         LIMIT 30`
      ),
      pool.query(
        `SELECT COALESCE(ROUND(AVG(r.rating)::numeric, 1), 0) AS average_rating,
                COUNT(r.id)::int AS review_count
         FROM product_reviews r
         JOIN products p ON p.id = r.product_id
         WHERE p.is_active = true AND p.is_published = true`
      ),
    ]);

    return NextResponse.json({
      reviews: reviews.rows,
      averageRating: Number(summary.rows[0]?.average_rating || 0),
      reviewCount: Number(summary.rows[0]?.review_count || 0),
    }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("Recent public reviews GET failed", error);
    return NextResponse.json(
      { error: "Не удалось загрузить отзывы" },
      { status: 500 }
    );
  }
}
