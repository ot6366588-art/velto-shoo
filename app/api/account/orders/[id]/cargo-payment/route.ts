import { NextRequest,NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId } from "@/lib/customer-auth";
import { getProductImagesBucket } from "@/lib/product-images";

export const runtime="nodejs";

export async function POST(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const customerId=getCustomerId(request);
 if(!customerId)return NextResponse.json({error:"Войдите в аккаунт, чтобы оплатить карго"},{status:401});
 try {
  const {id}=await params;
  const body=await request.json();
  const receiptUrl=String(body.receiptUrl||"");
  if(!/^\/api\/images\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(receiptUrl))return NextResponse.json({error:"Загрузите корректную фотографию чека"},{status:400});
  const key=receiptUrl.slice("/api/images/".length);
  const image=await getProductImagesBucket().get(key);
  if(!image)return NextResponse.json({error:"Фотография чека не найдена"},{status:400});
  const result=await pool.query(`UPDATE orders SET cargo_payment_receipt_url=$1,cargo_payment_status='pending_review',updated_at=NOW() WHERE id=$2 AND customer_id=$3 AND cargo_fee_uzs>0 AND cargo_payment_status IN ('pending','rejected') RETURNING order_number,cargo_fee_uzs`,[receiptUrl,id,customerId]);
  if(!result.rowCount)return NextResponse.json({error:"Заказ не найден или карго уже оплачено"},{status:404});
  const token=process.env.TELEGRAM_REGISTER_BOT_TOKEN,adminChat=process.env.TELEGRAM_ADMIN_CHAT_ID;
  if(token&&adminChat){try{const caption="🧾 Клиент отправил чек за карго\\nЗаказ №"+result.rows[0].order_number+"\\nСумма: "+Number(result.rows[0].cargo_fee_uzs).toLocaleString("ru-RU")+" сум";const sent=await fetch("https://api.telegram.org/bot"+token+"/sendPhoto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:adminChat,photo:new URL(receiptUrl,request.url).toString(),caption,reply_markup:{inline_keyboard:[[{text:"✅ Подтвердить оплату карго",callback_data:"cargo_approve:"+id}],[{text:"❌ Отклонить оплату карго",callback_data:"cargo_reject:"+id}]]}})});if(!sent.ok)console.error("Cargo receipt Telegram photo failed",await sent.text());}catch(error){console.error("Cargo receipt admin notification failed",error);}}
  return NextResponse.json({ok:true,status:"pending_review"});
 }catch(error){console.error("Cargo payment receipt submission failed",error);return NextResponse.json({error:"Не удалось отправить чек за карго"},{status:500});}
}
