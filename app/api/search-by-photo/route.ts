import { NextResponse } from "next/server";
import { indexMissingProducts, findSimilar, SearchError, MAX_BYTES } from "@/lib/visual-search";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Загрузите фотографию товара." }, { status: 400 });
    }
    if (file.size < 1 || file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Размер фотографии должен быть не больше 6 МБ." }, { status: 413 });
    }

    // Gradually backfill old products. New/edited products are indexed when saved in admin.
    const indexing = await indexMissingProducts(5);
    const matches = await findSimilar(new Uint8Array(await file.arrayBuffer()));
    if (!matches.length) {
      return NextResponse.json({
        products: [],
        indexing,
        message: indexing.remaining > 0
          ? "Каталог ещё индексируется. Повторите поиск через несколько секунд."
          : "Похожих товаров пока не найдено.",
      });
    }

    const ids = matches.map(item => item.id);
    const result = await pool.query(
      `SELECT p.id::text AS id,p.name,p.price_uzs,p.product_mode,p.image_url,p.gallery,p.stock_quantity
       FROM products p
       WHERE p.id::text = ANY($1::text[]) AND p.is_active=true AND p.is_published=true`,
      [ids],
    );
    const byId = new Map(result.rows.map((row: Record<string, unknown>) => [String(row.id), row]));
    const products = matches.flatMap(match => {
      const row = byId.get(match.id);
      return row ? [{ ...row, similarity: match.similarity }] : [];
    });
    return NextResponse.json({ products, indexing });
  } catch (error) {
    if (error instanceof SearchError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Photo product search failed", error);
    return NextResponse.json({
      error: "Не удалось выполнить поиск по фотографии. Попробуйте ещё раз.",
    }, { status: 500 });
  }
}
