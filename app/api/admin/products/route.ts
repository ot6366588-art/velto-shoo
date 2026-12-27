import { NextRequest,NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
export const runtime="nodejs";
export async function GET(request:NextRequest){
 const denied=requireAdmin(request);if(denied)return denied;
 try{const r=await pool.query(`SELECT p.id,p.name,p.slug,p.description,p.price_uzs,p.compare_at_price_uzs,p.product_mode,p.image_url,p.sizes,p.colors,p.weight_grams,p.material,p.fit_notes,p.is_active,p.is_published,p.stock_quantity,c.name AS category FROM products p LEFT JOIN categories c ON c.id=p.category_id ORDER BY p.created_at DESC`);return NextResponse.json(r.rows)}catch(e){console.error(e);return NextResponse.json({error:"Could not load products"},{status:500})}
}
export async function POST(request:NextRequest){
 const denied=requireAdmin(request);if(denied)return denied;
 try{
  const b=await request.json();const name=String(b.name??"").trim().slice(0,180);const category=String(b.category??"Clothing").trim().slice(0,80);const price=Math.round(Number(b.priceUzs));const mode=b.mode==="IN_STOCK"?"IN_STOCK":"PREORDER";
  if(!name||!Number.isFinite(price)||price<0)return NextResponse.json({error:"Укажи название и корректную цену"},{status:400});
  const imageUrl=String(b.imageUrl??"");if(!imageUrl.startsWith("https://")&&!/^\\/api\\/images\\/[0-9a-f-]{36}\\.(jpg|png|webp|avif)$/i.test(imageUrl))return NextResponse.json({error:"Загрузи фотографию товара"},{status:400});
  const slug=(String(b.slug??name).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,140)||"product")+"-"+randomUUID().slice(0,8);
  const catSlug=category.toLowerCase().replace(/[^a-z0-9а-яё]+/gi,"-").replace(/^-|-$/g,"");
  const c=await pool.query("INSERT INTO categories(name,slug) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id",[category,catSlug]);
  const r=await pool.query(`INSERT INTO products(name,slug,description,category_id,price_uzs,compare_at_price_uzs,product_mode,image_url,stock_quantity,is_active,is_published,weight_grams,sizes,colors,material,fit_notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11,$12,$13,$14,$15) RETURNING *`,[name,slug,String(b.description??""),c.rows[0].id,price,b.compareAtPrice?Math.round(Number(b.compareAtPrice)):null,mode,String(b.imageUrl??""),Math.max(0,Math.round(Number(b.stockQuantity)||0)),b.published!==false,Math.max(0,Math.round(Number(b.weightGrams)||0)),JSON.stringify(Array.isArray(b.sizes)?b.sizes:[]),JSON.stringify(Array.isArray(b.colors)?b.colors:[]),String(b.material??""),String(b.fitNotes??"")]);
  return NextResponse.json(r.rows[0],{status:201});
 }catch(e){console.error(e);return NextResponse.json({error:"Не удалось сохранить товар"},{status:500})}
}