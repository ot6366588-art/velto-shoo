import { NextRequest,NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
import { indexProductImages } from "@/lib/visual-search";
export const runtime="nodejs";

export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(request);if(denied)return denied;
 const client=await pool.connect();
 try{
  const {id}=await params;const b=await request.json();
  await client.query("BEGIN");
  let categoryId:any=null;
  if(typeof b.category==="string"&&b.category.trim()){
   const name=b.category.trim().slice(0,80);
   const slug=name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-"+id.slice(0,8);
   const c=await client.query("INSERT INTO categories(name,slug) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id",[name,slug]);
   categoryId=c.rows[0].id;
  }
  const sql="UPDATE products SET name=COALESCE($2,name),description=COALESCE($3,description),price_uzs=COALESCE($4,price_uzs),compare_at_price_uzs=CASE WHEN $5::boolean THEN $6::integer ELSE compare_at_price_uzs END,product_mode=COALESCE($7,product_mode),image_url=COALESCE($8,image_url),gallery=COALESCE($19::jsonb,gallery),color_images=COALESCE($20::jsonb,color_images),weight_grams=COALESCE($9,weight_grams),sizes=COALESCE($10,sizes),colors=COALESCE($11,colors),is_active=COALESCE($12,is_active),is_published=COALESCE($13,is_published),stock_quantity=COALESCE($14,stock_quantity),material=COALESCE($15,material),fit_notes=COALESCE($16,fit_notes),is_featured=COALESCE($17,is_featured),category_id=COALESCE($18,category_id),updated_at=NOW() WHERE id=$1 RETURNING *";
  const r=await client.query(sql,[id,b.name??null,b.description??null,b.priceUzs==null?null:Math.max(0,Math.round(Number(b.priceUzs))),b.compareAtPrice!==undefined,b.compareAtPrice==null||b.compareAtPrice===""?null:Math.max(0,Math.round(Number(b.compareAtPrice))),b.mode??null,b.imageUrl??null,b.weightGrams==null?null:Math.max(0,Math.round(Number(b.weightGrams))),b.sizes?JSON.stringify(b.sizes):null,b.colors?JSON.stringify(b.colors):null,b.isActive??null,b.isPublished??null,b.stockQuantity==null?null:Math.max(0,Math.round(Number(b.stockQuantity))),b.material??null,b.fitNotes??null,b.featured??null,categoryId,Array.isArray(b.gallery)?JSON.stringify(b.gallery.filter((x:unknown)=>typeof x==="string"&&(x.startsWith("/api/images/")||x.startsWith("https://"))).slice(0,8)):null,b.colorImages&&typeof b.colorImages==="object"&&!Array.isArray(b.colorImages)?JSON.stringify(Object.fromEntries(Object.entries(b.colorImages).filter(([k,v])=>typeof k==="string"&&typeof v==="string"&&(v.startsWith("/api/images/")||v.startsWith("https://"))).slice(0,20))):null]);
  if(!r.rowCount){await client.query("ROLLBACK");return NextResponse.json({error:"Товар не найден"},{status:404});}
  await client.query("COMMIT");
  try { await indexProductImages(id); }
  catch (indexError) { console.error("Product updated but visual indexing failed", indexError); }
  return NextResponse.json(r.rows[0]);
 }catch(e){await client.query("ROLLBACK").catch(()=>{});console.error(e);return NextResponse.json({error:"Не удалось обновить товар"},{status:500});}
 finally{await client.release();}
}
export async function DELETE(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(request);if(denied)return denied;
 try{const {id}=await params;const r=await pool.query("UPDATE products SET is_active=false,is_published=false,updated_at=NOW() WHERE id=$1 RETURNING id",[id]);if(!r.rowCount)return NextResponse.json({error:"Товар не найден"},{status:404});return NextResponse.json({ok:true});}
 catch(e){console.error(e);return NextResponse.json({error:"Не удалось архивировать товар"},{status:500});}
}