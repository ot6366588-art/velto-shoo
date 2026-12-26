import { requireAdmin } from "@/lib/require-admin";
import {NextRequest,NextResponse} from "next/server";
import {databaseConfigured,sql} from "@/lib/db";
export const runtime="nodejs";
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{const promotions=await sql`SELECT id,code,discount_percent,is_active,starts_at,ends_at,usage_limit,usage_count FROM promo_codes ORDER BY created_at DESC`;return NextResponse.json({promotions});}
 catch{return NextResponse.json({error:"Unable to load promotions"},{status:500});}
}
export async function POST(request:NextRequest){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const b=await request.json();const code=String(b.code||"").trim().toUpperCase();const discount=Number(b.discountPercent);const limit=b.usageLimit?Number(b.usageLimit):null;
  if(!/^[A-Z0-9_-]{3,32}$/.test(code)||!Number.isInteger(discount)||discount<1||discount>90||(limit!==null&&(!Number.isInteger(limit)||limit<1)))return NextResponse.json({error:"Проверьте промокод, скидку и лимит."},{status:400});
  const [promo]=await sql`INSERT INTO promo_codes(code,discount_percent,usage_limit,ends_at) VALUES(${code},${discount},${limit},${b.endsAt||null}) RETURNING *`;
  return NextResponse.json({promotion:promo},{status:201});
 }catch{return NextResponse.json({error:"Промокод уже существует или данные некорректны."},{status:400});}
}
export async function PATCH(request:NextRequest){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{const b=await request.json();if(typeof b.id!=="string"||typeof b.isActive!=="boolean")return NextResponse.json({error:"Invalid request"},{status:400});const [p]=await sql`UPDATE promo_codes SET is_active=${b.isActive} WHERE id=${b.id} RETURNING id,is_active`;if(!p)return NextResponse.json({error:"Not found"},{status:404});return NextResponse.json({promotion:p});}
 catch{return NextResponse.json({error:"Unable to update promotion"},{status:400});}
}