import { requireAdmin } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { databaseConfigured, sql } from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const [summary]=await sql`SELECT
    (SELECT COUNT(*)::int FROM products WHERE is_active=TRUE) AS products,
    (SELECT COUNT(*)::int FROM orders) AS orders,
    (SELECT COUNT(*)::int FROM customers) AS customers,
    (SELECT COALESCE(SUM(total_uzs),0)::bigint FROM orders WHERE status IN ('processing','shipped','delivered')) AS revenue,
    (SELECT COUNT(*)::int FROM orders WHERE status='new') AS new_orders,
    (SELECT COUNT(*)::int FROM products WHERE is_active=TRUE AND stock_quantity<=5) AS low_stock
  `;
  const latest=await sql`SELECT id,order_number,customer_name,phone,total_uzs,status,created_at FROM orders ORDER BY created_at DESC LIMIT 8`;
  return NextResponse.json({summary,latest});
 }catch{return NextResponse.json({error:"Unable to load dashboard"},{status:500});}
}