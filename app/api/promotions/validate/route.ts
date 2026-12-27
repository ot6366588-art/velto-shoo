import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
export const runtime = "nodejs";
export async function POST(request:NextRequest) {
  try {
    const body=await request.json();
    const code=String(body.code??"").trim().toUpperCase().slice(0,40);
    const subtotal=Math.max(0,Math.round(Number(body.subtotal)||0));
    if(!code||!subtotal) return NextResponse.json({valid:false,error:"Укажи промокод и товары в корзине"},{status:400});
    const result=await pool.query("SELECT discount_percent FROM promo_codes WHERE upper(code)=upper($1) AND is_active=true AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW()) AND (usage_limit IS NULL OR usage_count<usage_limit)",[code]);
    if(!result.rowCount) return NextResponse.json({valid:false,error:"Промокод недействителен или истёк"},{status:404});
    const percent=Number(result.rows[0].discount_percent);
    return NextResponse.json({valid:true,discountPercent:percent,discountUzs:Math.round(subtotal*percent/100)});
  } catch(error) { console.error("Promo validation failed",error); return NextResponse.json({error:"Не удалось проверить промокод"},{status:500}); }
}