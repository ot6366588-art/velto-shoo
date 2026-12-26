import { requireAdmin } from "@/lib/require-admin";
import { NextRequest,NextResponse } from "next/server";
import { databaseConfigured,sql } from "@/lib/db";
export const runtime="nodejs";
const validStatuses=["new","processing","shipped","delivered","cancelled"];
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const orders=await sql`SELECT o.id,o.order_number,o.customer_name,o.phone,o.address,o.delivery_method,o.payment_method,o.payment_status,o.status,o.subtotal_uzs,o.total_uzs,o.notes,o.created_at,
   COALESCE(json_agg(json_build_object('name',oi.product_name,'quantity',oi.quantity,'price',oi.unit_price_uzs)) FILTER(WHERE oi.id IS NOT NULL),'[]') AS items
   FROM orders o LEFT JOIN order_items oi ON oi.order_id=o.id GROUP BY o.id ORDER BY o.created_at DESC LIMIT 200`;
  return NextResponse.json({orders});
 }catch{return NextResponse.json({error:"Unable to load orders"},{status:500});}
}
export async function PATCH(request:NextRequest){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const body=await request.json();
  if(typeof body.id!=="string"||!validStatuses.includes(body.status))return NextResponse.json({error:"Invalid order or status"},{status:400});
  const [order]=await sql`UPDATE orders SET status=${body.status},updated_at=NOW() WHERE id=${body.id} RETURNING id,order_number,status`;
  if(!order)return NextResponse.json({error:"Order not found"},{status:404});
  return NextResponse.json({order});
 }catch{return NextResponse.json({error:"Unable to update order"},{status:400});}
}