import { requireAdmin } from "@/lib/require-admin";
import {NextResponse} from "next/server";
import {databaseConfigured,sql} from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const daily=await sql`SELECT TO_CHAR(date_trunc('day',created_at),'DD.MM') AS day,COALESCE(SUM(total_uzs),0)::bigint AS revenue,COUNT(*)::int AS orders FROM orders WHERE created_at>=NOW()-INTERVAL '30 days' AND status<>'cancelled' GROUP BY date_trunc('day',created_at) ORDER BY date_trunc('day',created_at)`;
  const byStatus=await sql`SELECT status,COUNT(*)::int AS count FROM orders GROUP BY status ORDER BY status`;
  const totals=await sql`SELECT COALESCE(SUM(total_uzs) FILTER(WHERE status IN('processing','shipped','delivered')),0)::bigint AS gross_revenue,COUNT(*)::int AS total_orders,COALESCE(AVG(total_uzs) FILTER(WHERE status<>'cancelled'),0)::bigint AS average_order FROM orders`;
  return NextResponse.json({daily,byStatus,totals:totals[0]});
 }catch{return NextResponse.json({error:"Unable to load analytics"},{status:500});}
}