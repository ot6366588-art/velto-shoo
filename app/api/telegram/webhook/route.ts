import {NextRequest,NextResponse} from "next/server";
import {pool} from "@/lib/db";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const secret=process.env.TELEGRAM_WEBHOOK_SECRET;const token=process.env.TELEGRAM_BOT_TOKEN;
 if(!secret||!token)return NextResponse.json({error:"Telegram webhook is not configured"},{status:503});
 if(request.headers.get("x-telegram-bot-api-secret-token")!==secret)return NextResponse.json({error:"Forbidden"},{status:403});
 try{
  const update=await request.json();const message=update.message;const chatId=message?.chat?.id;const text=String(message?.text??"");
  if(!chatId)return NextResponse.json({ok:true});
  const base="https://api.telegram.org/bot"+token+"/sendMessage";
  if(message?.contact?.phone_number){
   const phone=String(message.contact.phone_number).replace(/[^+0-9]/g,"");
   const r=await pool.query("UPDATE customers SET telegram_chat_id=$1 WHERE regexp_replace(phone,'\\D','','g')=regexp_replace($2,'\\D','','g') RETURNING id",[String(chatId),phone]);
   const answer=r.rowCount?"✅ Telegram успешно связан с твоим профилем VELTO.SHOP. Теперь будем присылать обновления заказов.":"Не нашли заказ с этим номером телефона. Сначала оформи заказ на сайте с тем же номером.";
   await fetch(base,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,text:answer})});
  }else if(text.startsWith("/start")){
   await fetch(base,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,text:"Привет! Чтобы получать уведомления о заказах VELTO.SHOP, поделись номером телефона кнопкой ниже.",reply_markup:{keyboard:[[{text:"Поделиться номером телефона",request_contact:true}]],resize_keyboard:true,one_time_keyboard:true}})});
  }
  return NextResponse.json({ok:true});
 }catch(e){console.error("Telegram webhook failed",e);return NextResponse.json({ok:true})}
}