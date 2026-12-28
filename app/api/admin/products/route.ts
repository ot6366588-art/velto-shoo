import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
import { indexProductImages } from "@/lib/visual-search";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const result = await pool.query(`SELECT p.id,p.name,p.slug,p.description,p.price_uzs,p.compare_at_price_uzs,p.product_mode,p.image_url,p.gallery,p.sizes,p.colors,p.color_images,p.weight_grams,p.material,p.fit_notes,p.is_active,p.is_published,p.is_featured,p.stock_quantity,c.name AS category FROM products p LEFT JOIN categories c ON c.id=p.category_id ORDER BY p.created_at DESC`);
    return NextResponse.json(result.rows);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not load products" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim().slice(0, 180);
    const category = String(body.category ?? "Clothing").trim().slice(0, 80);
    const price = Math.round(Number(body.priceUzs));
    const mode = body.mode === "IN_STOCK" ? "IN_STOCK" : "PREORDER";

    if (!name || !Number.isFinite(price) || price < 0) {
      return NextResponse.json({ error: "Укажи название и корректную цену" }, { status: 400 });
    }

    const gallery = Array.isArray(body.gallery) ? body.gallery.filter((x: unknown) => typeof x === "string" && (x.startsWith("/api/images/") || x.startsWith("https://"))).slice(0, 8) : [];
    const imageUrl = String(body.imageUrl ?? gallery[0] ?? "");
    const localImage = imageUrl.startsWith("/api/images/") &&
      /^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(imageUrl.slice("/api/images/".length));
    if (!imageUrl.startsWith("https://") && !localImage) {
      return NextResponse.json({ error: "Загрузи фотографию товара" }, { status: 400 });
    }

    const slug = (String(body.slug ?? name).toLowerCase().normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 140) || "product") +
      "-" + randomUUID().slice(0, 8);
    const categorySlug = "category-" + randomUUID().slice(0, 8);

    const categoryResult = await pool.query(
      "INSERT INTO categories(name,slug) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id",
      [category, categorySlug]
    );

    const colorImages = body.colorImages && typeof body.colorImages === "object" && !Array.isArray(body.colorImages) ? Object.fromEntries(Object.entries(body.colorImages).filter(([k,v]) => typeof k === "string" && typeof v === "string" && (v.startsWith("/api/images/") || v.startsWith("https://"))).slice(0,20)) : {};
    const result = await pool.query(
      `INSERT INTO products(name,slug,description,category_id,price_uzs,compare_at_price_uzs,product_mode,image_url,gallery,stock_quantity,is_active,is_published,weight_grams,sizes,colors,color_images,material,fit_notes,is_featured)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,true,$11,$12,$13,$14,$15::jsonb,$16,$17,$18) RETURNING *`,
      [
        name, slug, String(body.description ?? ""), categoryResult.rows[0].id, price,
        body.compareAtPrice != null && body.compareAtPrice !== "" ? Math.round(Number(body.compareAtPrice)) : null,
        mode, imageUrl, JSON.stringify(gallery.length ? gallery : [imageUrl]), Math.max(0, Math.round(Number(body.stockQuantity) || 0)),
        body.published !== false, Math.max(0, Math.round(Number(body.weightGrams) || 0)),
        JSON.stringify(Array.isArray(body.sizes) ? body.sizes : []),
        JSON.stringify(Array.isArray(body.colors) ? body.colors : []), JSON.stringify(colorImages),
        String(body.material ?? ""), String(body.fitNotes ?? ""), body.featured === true
      ]
    );
    try { await indexProductImages(String(result.rows[0].id)); }
    catch (indexError) { console.error("Product saved but visual indexing failed", indexError); }
    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось сохранить товар" }, { status: 500 });
  }
}
