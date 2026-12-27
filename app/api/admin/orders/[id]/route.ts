import { NextRequest,NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
const statuses=["new","processing","shipped","delivered","cancelled"];
const labels:Record<string,string>={new:"Новый",processing:"В обработке",shipped:"Отправлен",delivered:"Доставлен",cancelled:"Отменён"};
export const runtime="nodejs";
export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const denied=requireAdmin(request);if(denied)return denied;
 try {
  const {id}=await params;const {status}=await request.json();
  if(!statuses.includes(status))return NextResponse.json({error:"Invalid status"},{status:400});
  const r=await pool.query(
   `UPDATE orders o SET status=$1,updated_at=NOW()
    WHERE o.id=$2
    RETURNING o.id,o.order_number,o.status,o.customer_id,o.customer_name,o.phone,
      (SELECT c.telegram_chat_id FROM customers c WHERE c.id=o.customer_id) AS telegram_chat_id`,
   [status,id]
  );
  if(!r.rowCount)return NextResponse.json({error:"Order not found"},{status:404});
  const order=r.rows[0],token=process.env.TELEGRAM_BOT_TOKEN;
  if(token&&order.telegram_chat_id){
   const message="📦 Обновление заказа VELTO.SHOP\n\nЗаказ №"+order.order_number+"\nНовый статус: "+(labels[status]||status)+"\n\nСпасибо, что выбираете VELTO.SHOP!";
   try{await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:order.telegram_chat_id,text:message})});}
   catch(error){console.error("Customer Telegram notification failed",error);}
  }
  return NextResponse.json({id:order.id,order_number:order.order_number,status:order.status,customer_id:order.customer_id});
 }catch(e){console.error(e);return NextResponse.json({error:"Could not update order"},{status:500});}
}