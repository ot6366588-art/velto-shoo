import {NextRequest,NextResponse} from "next/server";
import {databaseConfigured,sql} from "@/lib/db";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Promotions are unavailable"},{status:503});
 try{
  const b=await request.json();const code=String(b.code||"").trim().toUpperCase();
  const [p]=await sql`SELECT code,discount_percent,usage_limit,usage_count FROM promo_codes WHERE code=${code} AND is_active=TRUE AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW()) AND (usage_limit IS NULL OR usage_count<usage_limit)`;
  if(!p)return NextResponse.json({error:"Промокод недействителен или срок его действия истёк."},{status:404});
  return NextResponse.json({code:p.code,discountPercent:p.discount_percent});
 }catch{return NextResponse.json({error:"Не удалось проверить промокод."},{status:400});}
}