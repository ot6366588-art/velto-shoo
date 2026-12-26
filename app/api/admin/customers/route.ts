import { requireAdmin } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { databaseConfigured,sql } from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const customers=await sql`SELECT c.id,c.full_name,c.phone,c.email,c.created_at,COUNT(o.id)::int AS orders_count,COALESCE(SUM(o.total_uzs),0)::bigint AS total_spent FROM customers c LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.id ORDER BY c.created_at DESC LIMIT 500`;
  return NextResponse.json({customers});
 }catch{return NextResponse.json({error:"Unable to load customers"},{status:500});}
}