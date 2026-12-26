import { requireAdmin } from "@/lib/require-admin";
import { NextResponse } from "next/server";
import { databaseConfigured,sql } from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{const categories=await sql`SELECT id,name,slug FROM categories WHERE is_active=TRUE ORDER BY sort_order,name`;return NextResponse.json({categories});}
 catch{return NextResponse.json({error:"Unable to load categories"},{status:500});}
}