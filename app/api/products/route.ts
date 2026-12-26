import { NextResponse } from "next/server";
import { databaseConfigured, sql } from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"DATABASE_URL is not configured",products:[]},{status:503});
 try{
 const products=await sql`SELECT p.id,p.name,p.slug,p.description,p.price_uzs,p.compare_at_price_uzs,p.sku,p.image_url,p.stock_quantity,p.is_featured,c.name AS category,c.slug AS category_slug FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.is_active=TRUE ORDER BY p.is_featured DESC,p.created_at DESC`;
 return NextResponse.json({products});
 }catch{return NextResponse.json({error:"Unable to load products"},{status:500});}
}