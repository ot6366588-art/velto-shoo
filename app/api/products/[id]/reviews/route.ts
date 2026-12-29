import {NextRequest,NextResponse} from "next/server";
import {pool} from "@/lib/db";
export const runtime="nodejs";
export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;const r=await pool.query("SELECT rating,review_text,image_url,created_at FROM product_reviews WHERE product_id=$1 ORDER BY created_at DESC LIMIT 30",[id]);return NextResponse.json(r.rows)}catch(e){console.error(e);return NextResponse.json({error:"Could not load reviews"},{status:500})}
}
export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;const b=await request.json();const phone=String(b.phone??"").trim();const orderNumber=Number(b.orderNumber);const rating=Math.round(Number(b.rating));const review=String(b.review??"").trim().slice(0,1000);
  if(!phone||!Number.isSafeInteger(orderNumber)||rating<1||rating>5)return NextResponse.json({error:"Укажи номер заказа, телефон и оценку"},{status:400});
  const order=await pool.query("SELECT id FROM orders WHERE order_number=$1 AND phone=$2 AND status='delivered'",[orderNumber,phone]);
  if(!order.rowCount)return NextResponse.json({error:"Отзыв доступен только после получения заказа"},{status:403});
  const purchased=await pool.query("SELECT 1 FROM order_items WHERE order_id=$1 AND product_id=$2",[order.rows[0].id,id]);
  if(!purchased.rowCount)return NextResponse.json({error:"Этот товар не найден в указанном заказе"},{status:403});
  const saved=await pool.query("INSERT INTO product_reviews(product_id,order_id,customer_phone,rating,review_text) VALUES($1,$2,$3,$4,$5) ON CONFLICT(order_id,product_id) DO NOTHING RETURNING id",[id,order.rows[0].id,phone,rating,review]);
  if(!saved.rowCount)return NextResponse.json({error:"Для этого товара отзыв уже оставлен"},{status:409});
  return NextResponse.json({ok:true},{status:201});
 }catch(e){console.error(e);return NextResponse.json({error:"Не удалось сохранить отзыв"},{status:500})}
}