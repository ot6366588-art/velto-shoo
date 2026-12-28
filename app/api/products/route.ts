import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
export const runtime = "nodejs";
export async function GET() {
  if (!process.env.DATABASE_URL) return NextResponse.json([]);
  try {
    const result = await pool.query(`SELECT p.id,p.name,p.slug,p.description,p.price_uzs,p.compare_at_price_uzs,p.product_mode,p.image_url,p.gallery,p.sizes,p.colors,p.weight_grams,p.stock_quantity,p.is_featured,p.material,p.fit_notes,c.name AS category,COALESCE(AVG(r.rating),0) AS rating,COUNT(r.id)::int AS review_count FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN product_reviews r ON r.product_id=p.id WHERE p.is_active=true AND p.is_published=true AND p.product_mode='IN_STOCK' AND p.stock_quantity>0 GROUP BY p.id,c.name ORDER BY p.is_featured DESC,p.created_at DESC`);
    return NextResponse.json(result.rows.map(p=>({...p,price:Number(p.price_uzs),oldPrice:p.compare_at_price_uzs?Number(p.compare_at_price_uzs):undefined,mode:p.product_mode,image:p.image_url||"",weight:Number(p.weight_grams),sizes:p.sizes||[],colors:p.colors||[],rating:Number(p.rating)||0,reviewCount:Number(p.review_count)||0})));
  } catch(error) { console.error("Product listing failed",error); return NextResponse.json({error:"Could not load products"},{status:500}); }
}