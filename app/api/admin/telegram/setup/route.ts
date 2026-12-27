import {NextRequest,NextResponse} from "next/server";
import {requireAdmin} from "@/lib/require-admin";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const denied=requireAdmin(request);if(denied)return denied;
 const token=process.env.TELEGRAM_BOT_TOKEN;const secret=process.env.TELEGRAM_WEBHOOK_SECRET;
 const host=process.env.NEXT_PUBLIC_STORE_URL||process.env.VERCEL_URL;
 if(!token||!secret||!host)return NextResponse.json({error:"Добавь TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET и NEXT_PUBLIC_STORE_URL в Vercel Environment Variables"},{status:503});
 const base=host.startsWith("http")?host:"https://"+host;
 try{
  const r=await fetch("https://api.telegram.org/bot"+token+"/setWebhook",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:base.replace(/\/$/,"")+"/api/telegram/webhook",secret_token:secret,allowed_updates:["message"],drop_pending_updates:false})});
  const data=await r.json();if(!r.ok||!data.ok)return NextResponse.json({error:data.description||"Telegram не принял webhook"},{status:502});
  return NextResponse.json({ok:true,description:"Telegram webhook подключён"});
 }catch(e){console.error(e);return NextResponse.json({error:"Не удалось подключить Telegram"},{status:502})}
}