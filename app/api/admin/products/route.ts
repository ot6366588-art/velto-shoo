import { requireAdmin } from "@/lib/require-admin";
import { NextRequest, NextResponse } from "next/server";
import { databaseConfigured, sql } from "@/lib/db";
export const runtime = "nodejs";

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!databaseConfigured() || !sql) return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  try {
    const products = await sql`SELECT p.*,c.name AS category_name FROM products p LEFT JOIN categories c ON c.id=p.category_id ORDER BY p.created_at DESC`;
    return NextResponse.json({ products });
  } catch { return NextResponse.json({ error: "Unable to load products." }, { status: 500 }); }
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!databaseConfigured() || !sql) return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  let body: { name?: string; description?: string; categoryId?: string | null; priceUzs?: number; compareAtPriceUzs?: number | null; sku?: string; imageUrl?: string; stockQuantity?: number; isFeatured?: boolean };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const name = body.name?.trim();
  const price = Number(body.priceUzs);
  const stock = body.stockQuantity ?? 0;
  if (!name || name.length > 180 || !Number.isInteger(price) || price < 0 || !Number.isInteger(stock) || stock < 0) {
    return NextResponse.json({ error: "Название, корректная цена и остаток обязательны." }, { status: 400 });
  }
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9а-яё]+/gi,"-").replace(/^-|-$/g,"") + "-" + crypto.randomUUID().slice(0,8);
  try {
    const [product] = await sql`
      INSERT INTO products(name,slug,description,category_id,price_uzs,compare_at_price_uzs,sku,image_url,stock_quantity,is_featured)
      VALUES(${name},${slug},${body.description ?? ""},${body.categoryId ?? null},${price},${body.compareAtPriceUzs ?? null},${body.sku ?? null},${body.imageUrl ?? null},${stock},${body.isFeatured ?? false})
      RETURNING *
    `;
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("duplicate key") ? "Товар с таким SKU уже существует." : "Не удалось сохранить товар.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}