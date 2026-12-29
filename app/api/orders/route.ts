import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getProductImagesBucket } from "@/lib/product-images";
import { getCustomerId, setCustomerCookie } from "@/lib/customer-auth";
export const runtime = "nodejs";
type Item = { productId: string | number; name: string; size: string; color?: string; quantity: number; unitPrice: number; mode: "PREORDER" | "IN_STOCK" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request:NextRequest) {
  try {
    const url=new URL(request.url);const orderNumber=Number(url.searchParams.get("orderNumber"));const phone=String(url.searchParams.get("phone")??"").trim();
    if(!Number.isSafeInteger(orderNumber)||!phone)return NextResponse.json({error:"Укажи номер заказа и телефон"},{status:400});
    const r=await pool.query(`SELECT o.order_number,o.status,o.delivery_method,o.total_uzs,o.created_at,COALESCE(json_agg(json_build_object('name',i.product_name,'size',i.size_label,'color',i.color_label,'quantity',i.quantity)) FILTER(WHERE i.id IS NOT NULL),'[]') AS items FROM orders o LEFT JOIN order_items i ON i.order_id=o.id WHERE o.order_number=$1 AND regexp_replace(o.phone,'\\D','','g')=regexp_replace($2,'\\D','','g') GROUP BY o.id`,[orderNumber,phone]);
    if(!r.rowCount)return NextResponse.json({error:"Заказ не найден. Проверь номер и телефон."},{status:404});
    return NextResponse.json(r.rows[0]);
  } catch(e) { console.error(e);return NextResponse.json({error:"Не удалось найти заказ"},{status:500}); }
}
export async function POST(request: NextRequest) {
  const client = await pool.connect();
  let orderNumber = Date.now();
  let customerName = "";
  let phone = "";
  let address = "";
  let delivery = "air";
  let items: Item[] = [];
  try {
    const body = await request.json();
    customerName = String(body.customerName ?? "").trim().slice(0, 100);
    phone = String(body.phone ?? "").trim().slice(0, 40);
    address = String(body.address ?? "").trim().slice(0, 300);
    delivery = body.delivery === "one_day" ? "one_day" : body.delivery === "auto" ? "auto" : "air";
    const notes = String(body.comment ?? "").trim().slice(0, 1000);
    const promoCode = String(body.promo ?? "").trim().toUpperCase().slice(0, 40);
    const receiptUrl = String(body.receiptUrl ?? "").trim();
    if (!/^\/api\/images\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(receiptUrl)) return NextResponse.json({ error: "Загрузи корректную фотографию чека" }, { status: 400 });
    const receiptKey = receiptUrl.slice("/api/images/".length);
    const receiptObject = await getProductImagesBucket().get(receiptKey);
    if (!receiptObject) return NextResponse.json({ error: "Фотография чека не найдена. Загрузи её ещё раз." }, { status: 400 });
    items = body.items as Item[];
    if (!customerName || !phone || !Array.isArray(items) || items.length < 1 || items.length > 30) {
      return NextResponse.json({ error: "Invalid order details" }, { status: 400 });
    }
    const valid = items.every((item) => typeof item.name === "string" && typeof item.size === "string" && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 20 && Number.isFinite(item.unitPrice) && item.unitPrice > 0 && ["PREORDER", "IN_STOCK"].includes(item.mode));
    if (!valid) return NextResponse.json({ error: "Invalid order items" }, { status: 400 });
    await client.query("BEGIN");
    // Keep every checkout attached to the browser's signed customer session.
    // If a customer is already signed in, never switch their account based only on a typed phone number.
    const sessionCustomerId = getCustomerId(request);
    const sessionCustomer = sessionCustomerId
      ? await client.query("SELECT id FROM customers WHERE id=$1 FOR UPDATE", [sessionCustomerId])
      : { rowCount: 0, rows: [] as any[] };
    let customer;
    if (sessionCustomer.rowCount) {
      customer = await client.query("UPDATE customers SET full_name=$2 WHERE id=$1 RETURNING id", [sessionCustomer.rows[0].id, customerName]);
    } else {
      // Reuse an unlinked guest profile by phone. Do not expose an existing Telegram-linked account
      // to someone who only typed its phone number at checkout.
      const matchedCustomer = await client.query("SELECT id FROM customers WHERE regexp_replace(phone,'\\D','','g')=regexp_replace($1,'\\D','','g') AND telegram_chat_id IS NULL LIMIT 1 FOR UPDATE", [phone]);
      customer = matchedCustomer.rowCount
        ? await client.query("UPDATE customers SET full_name=$2 WHERE id=$1 RETURNING id", [matchedCustomer.rows[0].id, customerName])
        : await client.query("INSERT INTO customers (full_name, phone) VALUES ($1,$2) RETURNING id", [customerName, phone]);
    }
    let subtotal = 0;
    const verifiedItems = [];
    for (const item of items) {
      let productId: string | null = null;
      let name = item.name.slice(0,180);
      let price = Math.round(item.unitPrice);
      let weightGrams = 0;
      let verifiedMode: "PREORDER" | "IN_STOCK" = item.mode;
      let productData: any = null;
      if (typeof item.productId === "string" && uuidPattern.test(item.productId)) {
        const product = await client.query("SELECT id, name, price_uzs, weight_grams, product_mode, stock_quantity, image_url, color_images FROM products WHERE id=$1 AND is_active=true", [item.productId]);
        if (!product.rowCount) throw new Error("PRODUCT_UNAVAILABLE");
        productData = product.rows[0];
        productId = product.rows[0].id;
        name = product.rows[0].name;
        price = Number(product.rows[0].price_uzs);
        weightGrams = Math.max(0, Number(product.rows[0].weight_grams || 0));
        verifiedMode = product.rows[0].product_mode === "IN_STOCK" && Number(product.rows[0].stock_quantity) > 0 ? "IN_STOCK" : "PREORDER";
      }
      const lineTotal = price * item.quantity;
      subtotal += lineTotal;
      const selectedColor = String(item.color ?? "").slice(0,40);
      const colorImages = productData?.color_images || {};
      const imagePath = selectedColor && colorImages[selectedColor] ? colorImages[selectedColor] : productData?.image_url;
      const imageUrl = typeof imagePath === "string" ? (imagePath.startsWith("/") ? new URL(imagePath, request.url).toString() : imagePath) : null;
      verifiedItems.push({ productId, name, price, quantity: item.quantity, size: item.size.slice(0,24), color: selectedColor, imageUrl, mode: verifiedMode, weightGrams, lineTotal });
    }
    let discount = 0;
    if (promoCode) {
      const promo = await client.query("SELECT id, discount_percent FROM promo_codes WHERE upper(code)=upper($1) AND is_active=true AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW()) AND (usage_limit IS NULL OR usage_count<usage_limit) FOR UPDATE", [promoCode]);
      if (!promo.rowCount) throw new Error("PROMO_INVALID");
      discount = Math.round(subtotal * Number(promo.rows[0].discount_percent) / 100);
      await client.query("UPDATE promo_codes SET usage_count=usage_count+1 WHERE id=$1", [promo.rows[0].id]);
    }
    if (delivery === "one_day" && verifiedItems.some(item => item.mode !== "IN_STOCK")) delivery = "auto";
    const cargoWeightGrams = verifiedItems.filter(item => item.mode === "PREORDER").reduce((sum, item) => sum + item.weightGrams * item.quantity, 0);
    const billableWeightGrams = cargoWeightGrams > 0 ? Math.ceil(cargoWeightGrams / 100) * 100 : 0;
    // Cargo is quoted by the administrator after the order is received and paid separately.
    const deliveryFee = 0;
    const grandTotal = subtotal - discount;
    const inserted = await client.query(
      "INSERT INTO orders (order_number, customer_id, customer_name, phone, address, delivery_method, status, subtotal_uzs, delivery_fee_uzs, total_uzs, notes, payment_method, payment_status, payment_receipt_url, promo_code, discount_uzs) VALUES ($1,$2,$3,$4,$5,$6,'new',$7,$8,$9,$10,'bank_transfer','pending_review',$11,$12,$13) RETURNING id",
      [orderNumber, customer.rows[0].id, customerName, phone, address, delivery, subtotal, deliveryFee, grandTotal, notes, receiptUrl, promoCode || null, discount]
    );
    for (const item of verifiedItems) {
      await client.query(
        "INSERT INTO order_items (order_id, product_id, product_name, unit_price_uzs, quantity, line_total_uzs, size_label, color_label, product_mode) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [inserted.rows[0].id, item.productId, item.name, item.price, item.quantity, item.lineTotal, item.size, item.color, item.mode]
      );
    }
    await client.query("COMMIT");
    const token = process.env.TELEGRAM_REGISTER_BOT_TOKEN; // VELTO Register Bot for all admin notifications
    const customerBotToken = process.env.TELEGRAM_REGISTER_BOT_TOKEN; // Customer registration bot
    const adminChat = process.env.TELEGRAM_ADMIN_CHAT_ID;

    // Send an order-received confirmation to customers who linked Telegram.
    if (customerBotToken) {
      try {
        const linked = await pool.query("SELECT telegram_chat_id FROM customers WHERE id=$1 AND telegram_chat_id IS NOT NULL", [customer.rows[0].id]);
        const customerChat = linked.rows[0]?.telegram_chat_id;
        if (customerChat) {
          const confirmation = "✅ Ваш заказ принят в VELTO.SHOP!\\n\\nЗаказ №" + orderNumber + "\\nСтатус: Новый\\nКарго: будет рассчитано отдельно\\nСумма товаров: " + grandTotal.toLocaleString("ru-RU") + " сум\\n\\nМы сообщим вам об изменении статуса заказа.";
          const response = await fetch("https://api.telegram.org/bot"+customerBotToken+"/sendMessage", {
            method:"POST",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({chat_id:customerChat,text:confirmation})
          });
          if (!response.ok) console.error("Customer order confirmation failed", await response.text());
        }
      } catch (error) {
        console.error("Customer Telegram order confirmation failed", error);
      }
    }
    if (token && adminChat) {
      const rows = verifiedItems.map((item) => "• "+item.name+" / "+(item.size||"—")+(item.color?" / "+item.color:"")+" × "+item.quantity+" · "+(item.lineTotal).toLocaleString("ru-RU")+" сум").join("\n");
      const message = "🛍 НОВЫЙ ЗАКАЗ #"+orderNumber+"\n\nКлиент: "+customerName+"\nТелефон: "+phone+"\nДоставка: "+(delivery==="one_day"?"Доставка 1 день":delivery==="air"?"Авиа":"Авто")+"\n\n"+rows+"\n\nКарго: "+deliveryFee.toLocaleString("ru-RU")+" сум\nИтого: "+grandTotal.toLocaleString("ru-RU")+" сум\nОплата: перевод · чек загружен, ожидает проверки";
      try {
        const adminMessage = await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:adminChat,text:message,reply_markup:{inline_keyboard:[[{text:"✅ Подтвердить чек",callback_data:"payment_approve:"+inserted.rows[0].id+""}],[{text:"❌ Отклонить чек",callback_data:"payment_reject:"+inserted.rows[0].id+""}]]}})});
        if (!adminMessage.ok) console.error("Telegram admin order message failed", await adminMessage.text());
        const receiptPhoto = await fetch("https://api.telegram.org/bot"+token+"/sendPhoto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:adminChat,photo:new URL(receiptUrl,request.url).toString(),caption:"🧾 Чек основной оплаты · заказ №"+orderNumber})});
        if (!receiptPhoto.ok) console.error("Telegram main payment receipt photo failed", await receiptPhoto.text());
        const pictured = verifiedItems.filter(item => item.imageUrl).slice(0,10);
        if (pictured.length === 1) {
          const item = pictured[0];
          const caption = "📦 "+item.name+"\nРазмер: "+(item.size||"—")+"\nЦвет: "+(item.color||"—")+"\nКоличество: "+item.quantity;
          const photoResponse = await fetch("https://api.telegram.org/bot"+token+"/sendPhoto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:adminChat,photo:item.imageUrl,caption})});
          if (!photoResponse.ok) console.error("Telegram product photo failed", await photoResponse.text());
        } else if (pictured.length > 1) {
          const media = pictured.map((item,index)=>({type:"photo",media:item.imageUrl,caption:"📦 "+item.name+"\nРазмер: "+(item.size||"—")+"\nЦвет: "+(item.color||"—")+"\nКоличество: "+item.quantity}));
          const mediaResponse = await fetch("https://api.telegram.org/bot"+token+"/sendMediaGroup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:adminChat,media})});
          if (!mediaResponse.ok) console.error("Telegram product media failed", await mediaResponse.text());
        }
      } catch (error) { console.error("Telegram order notification failed",error); }
    }
    const response = NextResponse.json({ ok:true, orderId:inserted.rows[0].id, orderNumber, totalUzs:grandTotal, deliveryFeeUzs:deliveryFee, billableWeightGrams, discountUzs:discount, customerOrdersAvailable:true }, { status:201 });
    setCustomerCookie(response, customer.rows[0].id);
    return response;
  } catch (error) {
    await client.query("ROLLBACK").catch(()=>{});
    if (error instanceof Error && error.message==="PROMO_INVALID") return NextResponse.json({error:"Промокод недействителен или истёк"},{status:400});
    if (error instanceof Error && error.message==="PRODUCT_UNAVAILABLE") return NextResponse.json({error:"Один из товаров больше недоступен"},{status:409});
    console.error("Order creation failed",error);
    return NextResponse.json({error:"Не удалось создать заказ"},{status:500});
  } finally { await client.release(); }
}