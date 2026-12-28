import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
export const runtime = "nodejs";
type Item = { productId: string | number; name: string; size: string; color?: string; quantity: number; unitPrice: number; mode: "PREORDER" | "IN_STOCK" };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function GET(request:NextRequest) {
  try {
    const url=new URL(request.url);const orderNumber=Number(url.searchParams.get("orderNumber"));const phone=String(url.searchParams.get("phone")??"").trim();
    if(!Number.isSafeInteger(orderNumber)||!phone)return NextResponse.json({error:"Укажи номер заказа и телефон"},{status:400});
    const r=await pool.query(`SELECT o.order_number,o.status,o.delivery_method,o.total_uzs,o.created_at,COALESCE(json_agg(json_build_object('name',i.product_name,'size',i.size_label,'quantity',i.quantity)) FILTER(WHERE i.id IS NOT NULL),'[]') AS items FROM orders o LEFT JOIN order_items i ON i.order_id=o.id WHERE o.order_number=$1 AND regexp_replace(o.phone,'\\D','','g')=regexp_replace($2,'\\D','','g') GROUP BY o.id`,[orderNumber,phone]);
    if(!r.rowCount)return NextResponse.json({error:"Заказ не найден. Проверь номер и телефон."},{status:404});
    return NextResponse.json(r.rows[0]);
  } catch(e) { console.error(e);return NextResponse.json({error:"Не удалось найти заказ"},{status:500}); }
}
export async function POST(request: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "Order service is not configured" }, { status: 503 });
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
    delivery = body.delivery === "same_day" ? "same_day" : body.delivery === "auto" ? "auto" : "air";
    const notes = String(body.comment ?? "").trim().slice(0, 1000);
    const promoCode = String(body.promo ?? "").trim().toUpperCase().slice(0, 40);
    items = body.items as Item[];
    if (!customerName || !phone || !Array.isArray(items) || items.length < 1 || items.length > 30) {
      return NextResponse.json({ error: "Invalid order details" }, { status: 400 });
    }
    const valid = items.every((item) => typeof item.name === "string" && typeof item.size === "string" && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 20 && Number.isFinite(item.unitPrice) && item.unitPrice > 0 && ["PREORDER", "IN_STOCK"].includes(item.mode));
    if (!valid) return NextResponse.json({ error: "Invalid order items" }, { status: 400 });
    await client.query("BEGIN");
    const matchedCustomer = await client.query("SELECT id FROM customers WHERE regexp_replace(phone,'\\D','','g')=regexp_replace($1,'\\D','','g') LIMIT 1 FOR UPDATE", [phone]);
    const customer = matchedCustomer.rowCount
      ? await client.query("UPDATE customers SET full_name=$2 WHERE id=$1 RETURNING id", [matchedCustomer.rows[0].id, customerName])
      : await client.query("INSERT INTO customers (full_name, phone) VALUES ($1,$2) RETURNING id", [customerName, phone]);
    let subtotal = 0;
    const verifiedItems = [];
    for (const item of items) {
      let productId: string | null = null;
      let verifiedMode: "PREORDER" | "IN_STOCK" = item.mode;
      let name = item.name.slice(0,180);
      let price = Math.round(item.unitPrice);
      if (typeof item.productId === "string" && uuidPattern.test(item.productId)) {
        const product = await client.query("SELECT id, name, price_uzs, product_mode, stock_quantity, is_published FROM products WHERE id=$1 AND is_active=true FOR UPDATE", [item.productId]);
        if (!product.rowCount) throw new Error("PRODUCT_UNAVAILABLE");
        const dbProduct = product.rows[0];
        verifiedMode = dbProduct.product_mode === "IN_STOCK" ? "IN_STOCK" : "PREORDER";
        if (verifiedMode === "IN_STOCK") {
          const available = Number(dbProduct.stock_quantity) || 0;
          if (!dbProduct.is_published || available < item.quantity) throw new Error("STOCK_UNAVAILABLE");
          await client.query("UPDATE products SET stock_quantity=stock_quantity-$2, updated_at=NOW() WHERE id=$1", [dbProduct.id, item.quantity]);
        }
        productId = dbProduct.id;
        name = dbProduct.name;
        price = Number(dbProduct.price_uzs);
      }
      const lineTotal = price * item.quantity;
      subtotal += lineTotal;
      verifiedItems.push({ productId, name, price, quantity: item.quantity, size: item.size.slice(0,24), color: String(item.color ?? "").slice(0,40), mode: verifiedMode, lineTotal });
    }
    let discount = 0;
    if (promoCode) {
      const promo = await client.query("SELECT id, discount_percent FROM promo_codes WHERE upper(code)=upper($1) AND is_active=true AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW()) AND (usage_limit IS NULL OR usage_count<usage_limit) FOR UPDATE", [promoCode]);
      if (!promo.rowCount) throw new Error("PROMO_INVALID");
      discount = Math.round(subtotal * Number(promo.rows[0].discount_percent) / 100);
      await client.query("UPDATE promo_codes SET usage_count=usage_count+1 WHERE id=$1", [promo.rows[0].id]);
    }
    const inserted = await client.query(
      "INSERT INTO orders (order_number, customer_id, customer_name, phone, address, delivery_method, status, subtotal_uzs, delivery_fee_uzs, total_uzs, notes, payment_method, payment_status, promo_code, discount_uzs) VALUES ($1,$2,$3,$4,$5,$6,'new',$7,0,$8,$9,'cash_on_delivery','pending',$10,$11) RETURNING id",
      [orderNumber, customer.rows[0].id, customerName, phone, address, delivery, subtotal, subtotal-discount, notes, promoCode || null, discount]
    );
    for (const item of verifiedItems) {
      await client.query(
        "INSERT INTO order_items (order_id, product_id, product_name, unit_price_uzs, quantity, line_total_uzs, size_label, color_label, product_mode) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [inserted.rows[0].id, item.productId, item.name, item.price, item.quantity, item.lineTotal, item.size, item.color, item.mode]
      );
    }
    await client.query("COMMIT");
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const adminChat = process.env.TELEGRAM_ADMIN_CHAT_ID;

    // Send an order-received confirmation to customers who linked Telegram.
    if (token) {
      try {
        const linked = await pool.query("SELECT telegram_chat_id FROM customers WHERE id=$1 AND telegram_chat_id IS NOT NULL", [customer.rows[0].id]);
        const customerChat = linked.rows[0]?.telegram_chat_id;
        if (customerChat) {
          const confirmation = "✅ Ваш заказ принят в VELTO.SHOP!\\n\\nЗаказ №" + orderNumber + "\\nСтатус: Новый\\nСумма: " + (subtotal-discount).toLocaleString("ru-RU") + " сум\\n\\nМы сообщим вам об изменении статуса заказа.";
          const response = await fetch("https://api.telegram.org/bot"+token+"/sendMessage", {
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
      const rows = verifiedItems.map((item) => "• "+item.name+" / "+item.size+" × "+item.quantity).join("\n");
      const message = "🛍 НОВЫЙ ЗАКАЗ #"+orderNumber+"\n\nКлиент: "+customerName+"\nТелефон: "+phone+"\nДоставка: "+(delivery==="same_day"?"Доставка за 1 день":delivery==="air"?"Авиа":"Авто")+"\n\n"+rows+"\n\nИтого: "+(subtotal-discount).toLocaleString("ru-RU")+" сум";
      try { await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:adminChat,text:message})}); }
      catch (error) { console.error("Telegram notification failed",error); }
    }
    return NextResponse.json({ ok:true, orderId:inserted.rows[0].id, orderNumber, totalUzs:subtotal-discount, discountUzs:discount }, { status:201 });
  } catch (error) {
    await client.query("ROLLBACK").catch(()=>{});
    if (error instanceof Error && error.message==="PROMO_INVALID") return NextResponse.json({error:"Промокод недействителен или истёк"},{status:400});
    if (error instanceof Error && error.message==="PRODUCT_UNAVAILABLE") return NextResponse.json({error:"Один из товаров больше недоступен"},{status:409});
    if (error instanceof Error && error.message==="STOCK_UNAVAILABLE") return NextResponse.json({error:"К сожалению, нужного количества товара уже нет в наличии"},{status:409});
    console.error("Order creation failed",error);
    return NextResponse.json({error:"Не удалось создать заказ"},{status:500});
  } finally { client.release(); }
}