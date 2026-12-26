import { requireAdmin } from "@/lib/require-admin";
import { NextRequest,NextResponse } from "next/server";
import { databaseConfigured,sql } from "@/lib/db";
export const runtime="nodejs";
type Context={params:Promise<{id:string}>};
export async function PATCH(request:NextRequest,context:Context){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 const {id}=await context.params;
 try{
  const b=await request.json();
  const name=typeof b.name==="string"?b.name.trim():"";
  const price=Number(b.priceUzs),stock=Number(b.stockQuantity);
  if(!name||!Number.isInteger(price)||price<0||!Number.isInteger(stock)||stock<0)return NextResponse.json({error:"Check product name, price and stock."},{status:400});
  const [p]=await sql`UPDATE products SET name=${name},description=${b.description??""},category_id=${b.categoryId||null},price_uzs=${price},compare_at_price_uzs=${b.compareAtPriceUzs?Number(b.compareAtPriceUzs):null},sku=${b.sku||null},image_url=${b.imageUrl||null},stock_quantity=${stock},is_featured=${Boolean(b.isFeatured)},updated_at=NOW() WHERE id=${id} RETURNING *`;
  if(!p)return NextResponse.json({error:"Product not found."},{status:404});
  return NextResponse.json({product:p});
 }catch{return NextResponse.json({error:"Unable to update product."},{status:400});}
}
export async function DELETE(_request:NextRequest,context:Context){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 const {id}=await context.params;
 try{const [p]=await sql`UPDATE products SET is_active=FALSE,updated_at=NOW() WHERE id=${id} RETURNING id`;if(!p)return NextResponse.json({error:"Product not found."},{status:404});return NextResponse.json({ok:true});}
 catch{return NextResponse.json({error:"Unable to archive product."},{status:400});}
}