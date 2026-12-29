import { NextRequest,NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
const statuses=["new","processing","shipped","delivered","cancelled"];
const labels:Record<string,string>={new:"Новый",processing:"В обработке",shipped:"Отправлен",delivered:"Доставлен",cancelled:"Отменён"};
export const runtime="nodejs";
export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const denied=requireAdmin(request);if(denied)return denied;
 try {
  const {id}=await params;const body=await request.json();
  const status=body.status==null?null:String(body.status);
  const paymentStatus=body.paymentStatus==null?null:String(body.paymentStatus);
  const cargoPaymentStatus=body.cargoPaymentStatus==null?null:String(body.cargoPaymentStatus);
  if(status!==null&&!statuses.includes(status))return NextResponse.json({error:"Invalid status"},{status:400});
  if(paymentStatus!==null&&!["pending_review","paid","rejected"].includes(paymentStatus))return NextResponse.json({error:"Invalid payment status"},{status:400});
  if(status===null&&paymentStatus===null)return NextResponse.json({error:"No changes supplied"},{status:400});
  const r=await pool.query(
   `UPDATE orders o SET status=COALESCE($1,o.status),payment_status=COALESCE($2,o.payment_status),updated_at=NOW()
    WHERE o.id=$3
    RETURNING o.id,o.order_number,o.status,o.payment_status,o.customer_id,o.customer_name,o.phone,
      (SELECT c.telegram_chat_id FROM customers c WHERE c.id=o.customer_id) AS telegram_chat_id`,
   [status,paymentStatus,id]
  );
  if(!r.rowCount)return NextResponse.json({error:"Order not found"},{status:404});
  const order=r.rows[0],token=process.env.TELEGRAM_BOT_TOKEN;
  if(status!==null&&token&&order.telegram_chat_id){
   const message="📦 Обновление заказа VELTO.SHOP\\n\\nЗаказ №"+order.order_number+"\\nНовый статус: "+(labels[status]||status)+"\\n\\nСпасибо, что выбираете VELTO.SHOP!";
   try{await fetch("https://api.telegram.org/bot"+customerToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:order.telegram_chat_id,text:message})});}
   catch(error){console.error("Customer Telegram notification failed",error);}
  }
  return NextResponse.json({id:order.id,order_number:order.order_number,status:order.status,payment_status:order.payment_status,customer_id:order.customer_id});
 }catch(e){console.error(e);return NextResponse.json({error:"Could not update order"},{status:500});}
}
export async function DELETE(_request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const denied=requireAdmin(_request);if(denied)return denied;
 const client=await pool.connect();
 try {
  const {id}=await params;
  await client.query("BEGIN");
  const found=await client.query("SELECT id,order_number FROM orders WHERE id=$1 FOR UPDATE",[id]);
  if(!found.rowCount){await client.query("ROLLBACK");return NextResponse.json({error:"Order not found"},{status:404});}
  await client.query("DELETE FROM order_items WHERE order_id=$1",[id]);
  await client.query("DELETE FROM orders WHERE id=$1",[id]);
  await client.query("COMMIT");
  return NextResponse.json({ok:true,orderNumber:found.rows[0].order_number});
 } catch(e) {
  await client.query("ROLLBACK").catch(()=>{});
  console.error("Order deletion failed",e);
  return NextResponse.json({error:"Не удалось удалить заказ"},{status:500});
 } finally {client.release();}
}
