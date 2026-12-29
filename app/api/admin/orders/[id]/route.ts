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
  if (id.startsWith("gift-")) {
   const giftId=id.slice(5), giftStatus=String(body.status||"");
   if(!["new","preparing","shipped","delivered","cancelled"].includes(giftStatus))return NextResponse.json({error:"Недопустимый статус подарка"},{status:400});
   const mapped=giftStatus==="shipped"?"sent":giftStatus==="delivered"?"completed":giftStatus;
   const updated=await pool.query(`UPDATE customer_gift_redemptions g SET status=$2,updated_at=NOW() FROM customers c WHERE g.id=$1 AND c.id=g.customer_id RETURNING g.id,g.status,c.telegram_chat_id,c.full_name`,[giftId,mapped]);
   if(!updated.rowCount)return NextResponse.json({error:"Заявка на подарок не найдена"},{status:404});
   const row=updated.rows[0],customerToken=process.env.TELEGRAM_REGISTER_BOT_TOKEN;
   const messages:Record<string,string>={preparing:"🎁 Ваш подарок VELTO принят в обработку.",sent:"🎁 Ваш подарок VELTO отправлен. Ожидайте уведомления о получении.",completed:"🎉 Ваш подарок VELTO выдан. Спасибо, что вы с нами!",cancelled:"Заявка на подарок VELTO отменена. Для возврата VLT свяжитесь с поддержкой."};
   if(customerToken&&row.telegram_chat_id&&messages[mapped])try{await fetch("https://api.telegram.org/bot"+customerToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:row.telegram_chat_id,text:messages[mapped]})});}catch(error){console.error("Gift status Telegram notification failed",error);}
   return NextResponse.json({id:"gift-"+row.id,status:giftStatus});
  }
  const status=body.status==null?null:String(body.status);
  const paymentStatus=body.paymentStatus==null?null:String(body.paymentStatus);
  const cargoPaymentStatus=body.cargoPaymentStatus==null?null:String(body.cargoPaymentStatus);
  const cargo=body.cargo&&typeof body.cargo==="object"?body.cargo:null;
  if(status!==null&&!statuses.includes(status))return NextResponse.json({error:"Invalid status"},{status:400});
  if(paymentStatus!==null&&!["pending_review","paid","rejected"].includes(paymentStatus))return NextResponse.json({error:"Invalid payment status"},{status:400});
  if(cargoPaymentStatus!==null&&!["pending","pending_review","paid","rejected"].includes(cargoPaymentStatus))return NextResponse.json({error:"Invalid cargo payment status"},{status:400});
  if(cargo&&(!(Number(cargo.weightGrams)>0)||!["air","auto"].includes(cargo.deliveryMethod)))return NextResponse.json({error:"Укажите вес и способ доставки"},{status:400});
  if(status===null&&paymentStatus===null&&cargoPaymentStatus===null&&!cargo)return NextResponse.json({error:"No changes supplied"},{status:400});
  const r=await pool.query(
   `UPDATE orders o SET
      status=COALESCE($1,o.status),
      payment_status=COALESCE($2,o.payment_status),
      cargo_weight_grams=CASE WHEN $4::boolean THEN $5 ELSE o.cargo_weight_grams END,
      cargo_billable_weight_grams=CASE WHEN $4::boolean THEN CEIL($5::numeric/100)*100 ELSE o.cargo_billable_weight_grams END,
      cargo_fee_uzs=CASE WHEN $4::boolean THEN ROUND((CEIL($5::numeric/100)*100)/100*CASE WHEN $6='auto' THEN COALESCE((SELECT (value->>'autoRatePer100g')::numeric FROM store_settings WHERE key='delivery'),11000) ELSE COALESCE((SELECT (value->>'airRatePer100g')::numeric FROM store_settings WHERE key='delivery'),14000) END)::integer ELSE o.cargo_fee_uzs END,
      cargo_payment_status=CASE WHEN $4::boolean THEN 'pending' ELSE COALESCE($7,o.cargo_payment_status) END,
      delivery_method=CASE WHEN $4::boolean THEN $6 ELSE o.delivery_method END,
      delivery_fee_uzs=CASE WHEN $4::boolean THEN 0 ELSE o.delivery_fee_uzs END,
      total_uzs=CASE WHEN $4::boolean THEN GREATEST(0,o.subtotal_uzs-o.discount_uzs) ELSE o.total_uzs END,
      updated_at=NOW()
    WHERE o.id=$3
    RETURNING o.id,o.order_number,o.status,o.payment_status,o.customer_id,o.customer_name,o.phone,o.cargo_fee_uzs,o.cargo_weight_grams,o.cargo_billable_weight_grams,o.cargo_payment_status,
      (SELECT c.telegram_chat_id FROM customers c WHERE c.id=o.customer_id) AS telegram_chat_id`,
   [status,paymentStatus,id,!!cargo,cargo?Math.round(Number(cargo.weightGrams)):0,cargo?.deliveryMethod||"air",cargoPaymentStatus]
  );
  if(!r.rowCount)return NextResponse.json({error:"Order not found"},{status:404});
  const order=r.rows[0],token=process.env.TELEGRAM_BOT_TOKEN,customerToken=process.env.TELEGRAM_REGISTER_BOT_TOKEN;
  if(cargo&&customerToken&&order.telegram_chat_id){
   const message="📦 Стоимость карго рассчитана!\n\nЗаказ №"+order.order_number+"\nСтоимость карго: "+Number(order.cargo_fee_uzs).toLocaleString("ru-RU")+" сум\n\nОткройте VELTO.SHOP → Профиль → Мои заказы, чтобы оплатить карго и отправить чек.";
   try{const response=await fetch("https://api.telegram.org/bot"+customerToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:order.telegram_chat_id,text:message})});if(!response.ok)console.error("Cargo notification failed",await response.text());}
   catch(error){console.error("Cargo notification failed",error);}
  }
  if(cargoPaymentStatus==="paid"&&customerToken&&order.telegram_chat_id){
   try{await fetch("https://api.telegram.org/bot"+customerToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:order.telegram_chat_id,text:"✅ Оплата карго по заказу №"+order.order_number+" подтверждена. Спасибо!"})});}
   catch(error){console.error("Cargo payment confirmation failed",error);}
  }
  if(status!==null&&customerToken&&order.telegram_chat_id){
   const message="📦 Обновление заказа VELTO.SHOP\n\nЗаказ №"+order.order_number+"\nНовый статус: "+(labels[status]||status)+"\n\nСпасибо, что выбираете VELTO.SHOP!";
   try{await fetch("https://api.telegram.org/bot"+customerToken+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:order.telegram_chat_id,text:message})});}
   catch(error){console.error("Customer Telegram notification failed",error);}
  }
  return NextResponse.json({id:order.id,order_number:order.order_number,status:order.status,payment_status:order.payment_status,cargo_fee_uzs:order.cargo_fee_uzs,cargo_payment_status:order.cargo_payment_status,customer_id:order.customer_id});
 }catch(e){console.error(e);return NextResponse.json({error:"Could not update order"},{status:500});}
}
export async function DELETE(_request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const denied=requireAdmin(_request);if(denied)return denied;
 const client=await pool.connect();
 try {
  const {id}=await params;
  await client.query("BEGIN");
  if(id.startsWith("gift-")){
   const giftId=id.slice(5);
   const gift=await client.query("SELECT id FROM customer_gift_redemptions WHERE id=$1 FOR UPDATE",[giftId]);
   if(!gift.rowCount){await client.query("ROLLBACK");return NextResponse.json({error:"Заявка на подарок не найдена"},{status:404});}
   await client.query("DELETE FROM customer_gift_redemptions WHERE id=$1",[giftId]);
   await client.query("COMMIT");
   return NextResponse.json({ok:true,giftRequestId:giftId});
  }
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
