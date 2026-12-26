import { NextResponse } from "next/server";
import { databaseConfigured, sql } from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
 if(!databaseConfigured()||!sql) return NextResponse.json({ok:true,database:"not_configured",app:"VELTO.SHOP"});
 try{await sql`SELECT 1`;return NextResponse.json({ok:true,database:"connected",app:"VELTO.SHOP"});}
 catch{return NextResponse.json({ok:false,database:"unavailable",app:"VELTO.SHOP"},{status:503});}
}