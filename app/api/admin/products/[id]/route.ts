import {NextRequest,NextResponse} from "next/server";
import {pool} from "@/lib/db";
import {requireAdmin} from "@/lib/require-admin";
export const runtime="nodejs";
export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(request);if(denied)return denied;
 try{const {id}=await params;const b=await request.json();const r=await pool.query(`UPDATE products SET name=COALESCE($2,name),description=COALESCE($3,description),price_uzs=COALESCE($4,price_uzs),product_mode=COALESCE($5,product_mode),image_url=COALESCE($6,image_url),weight_grams=COALESCE($7,weight_grams),sizes=COALESCE($8,sizes),colors=COALESCE($9,colors),is_active=COALESCE($10,is_active),is_published=COALESCE($11,is_published),updated_at=NOW() WHERE id=$1 RETURNING *`,[id,b.name??null,b.description??null,b.priceUzs==null?null:Math.round(Number(b.priceUzs)),b.mode??null,b.imageUrl??null,b.weightGrams==null?null:Math.max(0,Math.round(Number(b.weightGrams))),b.sizes?JSON.stringify(b.sizes):null,b.colors?JSON.stringify(b.colors):null,b.isActive??null,b.isPublished??null]);if(!r.rowCount)return NextResponse.json({error:"Product not found"},{status:404});return NextResponse.json(r.rows[0])}catch(e){console.error(e);return NextResponse.json({error:"Could not update product"},{status:500})}
}
export async function DELETE(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 const denied=requireAdmin(request);if(denied)return denied;
 try{const {id}=await params;const r=await pool.query("UPDATE products SET is_active=false,is_published=false,updated_at=NOW() WHERE id=$1 RETURNING id",[id]);if(!r.rowCount)return NextResponse.json({error:"Product not found"},{status:404});return NextResponse.json({ok:true})}catch(e){console.error(e);return NextResponse.json({error:"Could not archive product"},{status:500})}
}