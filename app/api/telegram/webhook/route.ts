import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { pool } from "@/lib/db";
export const runtime = "nodejs";
type Message = { text?: string; chat?: { id: number }; from?: { id: number; first_name?: string; last_name?: string; username?: string }; contact?: { phone_number?: string; user_id?: number } };
async function send(chatId:number|string,text:string,reply_markup?:unknown){
 const token=process.env.TELEGRAM_BOT_TOKEN;if(!token)throw new Error("TELEGRAM_BOT_TOKEN missing");
 await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,text,...(reply_markup?{reply_markup}:{})})});
}
function authorized(request:NextRequest){
 const expected=process.env.TELEGRAM_WEBHOOK_SECRET||"",supplied=request.headers.get("x-telegram-bot-api-secret-token")||"";
 if(!expected||!supplied)return false;const a=Buffer.from(expected),b=Buffer.from(supplied);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export async function POST(request:NextRequest){
 if(!authorized(request))return NextResponse.json({error:"Unauthorized"},{status:401});
 if(!process.env.TELEGRAM_BOT_TOKEN)return NextResponse.json({error:"Bot is not configured"},{status:503});
 try{
  const update=await request.json(),message:Message|undefined=update.message;
  if(!message?.chat?.id||!message.from?.id)return NextResponse.json({ok:true});
  const chatId=message.chat.id,from=message.from;
  if(message.text?.startsWith("/start")){
   const payload=message.text.trim().split(/\s+/)[1]||"";
   if(payload.startsWith("link_")){
    const raw=payload.slice(5);
    if(!/^[A-Za-z0-9_-]{20,100}$/.test(raw)){await send(chatId,"Ссылка подключения недействительна. Вернитесь на сайт и начните заново.");return NextResponse.json({ok:true});}
    const hash=createHash("sha256").update(raw).digest("hex");
    const linked=await pool.query("UPDATE telegram_link_tokens SET telegram_user_id=$2,telegram_chat_id=$3 WHERE token_hash=$1 AND used_at IS NULL AND expires_at>NOW() RETURNING id",[hash,String(from.id),String(chatId)]);
    if(!linked.rowCount){await send(chatId,"Ссылка устарела или уже использована. На сайте VELTO.SHOP нажмите «Создать аккаунт» ещё раз.");return NextResponse.json({ok:true});}
    await send(chatId,"Добро пожаловать в VELTO.SHOP! Подтвердите аккаунт, поделившись своим номером телефона. Нажмите кнопку ниже.",{keyboard:[[{text:"📱 Поделиться моим номером",request_contact:true}]],resize_keyboard:true,one_time_keyboard:true});
    return NextResponse.json({ok:true});
   }
   await send(chatId,"Здравствуйте! Чтобы подключить аккаунт, откройте VELTO.SHOP и нажмите «Создать аккаунт» в профиле.");
   return NextResponse.json({ok:true});
  }
  if(message.contact){
   if(message.contact.user_id!==from.id){await send(chatId,"Отправьте только собственный номер через кнопку «Поделиться моим номером».");return NextResponse.json({ok:true});}
   const phone=String(message.contact.phone_number||"").trim().slice(0,40);
   if(!phone){await send(chatId,"Не удалось прочитать номер. Попробуйте ещё раз.");return NextResponse.json({ok:true});}
   const client=await pool.connect();
   try{
    await client.query("BEGIN");
    const pending=await client.query("SELECT id FROM telegram_link_tokens WHERE telegram_user_id=$1 AND telegram_chat_id=$2 AND used_at IS NULL AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1 FOR UPDATE",[String(from.id),String(chatId)]);
    if(!pending.rowCount){await client.query("ROLLBACK");await send(chatId,"Ссылка подключения истекла. Вернитесь на сайт и начните регистрацию заново.");return NextResponse.json({ok:true});}
    const existing=await client.query("SELECT id,telegram_chat_id FROM customers WHERE regexp_replace(phone,'\\D','','g')=regexp_replace($1,'\\D','','g') LIMIT 1 FOR UPDATE",[phone]);
    if(existing.rowCount&&existing.rows[0].telegram_chat_id&&existing.rows[0].telegram_chat_id!==String(chatId)){await client.query("ROLLBACK");await send(chatId,"Этот номер уже связан с другим Telegram. Обратитесь в поддержку VELTO.SHOP.");return NextResponse.json({ok:true});}
    const fullName=[from.first_name,from.last_name].filter(Boolean).join(" ")||"Клиент VELTO.SHOP";
    let customer;
    if(existing.rowCount){
     customer=await client.query("UPDATE customers SET telegram_chat_id=$2,telegram_username=$3 WHERE id=$1 RETURNING id",[existing.rows[0].id,String(chatId),from.username||null]);
    }else{
     customer=await client.query("INSERT INTO customers(full_name,phone,telegram_chat_id,telegram_username) VALUES($1,$2,$3,$4) RETURNING id",[fullName,phone,String(chatId),from.username||null]);
    }
    await client.query("UPDATE telegram_link_tokens SET customer_id=$1,used_at=NOW() WHERE id=$2",[customer.rows[0].id,pending.rows[0].id]);
    await client.query("COMMIT");
    await send(chatId,"✅ Аккаунт VELTO.SHOP подключён! Теперь уведомления о статусе заказов будут приходить сюда. Вернитесь на сайт, чтобы завершить подключение.",{inline_keyboard:[[{text:"Вернуться на сайт VELTO.SHOP",url:new URL(request.url).origin}]]});
   }catch(error){await client.query("ROLLBACK").catch(()=>{});console.error("Telegram contact linking failed",error);await send(chatId,"Не удалось подключить аккаунт. Попробуйте позже.");}
   finally{await client.release();}
   return NextResponse.json({ok:true});
  }
  await send(chatId,"Для подключения аккаунта откройте сайт VELTO.SHOP и нажмите «Создать аккаунт» в профиле.");
  return NextResponse.json({ok:true});
 }catch(error){console.error("Telegram webhook failed",error);return NextResponse.json({ok:true});}
}