import { NextRequest, NextResponse } from "next/server";
import { databaseConfigured, sql } from "@/lib/db";

export const runtime = "nodejs";

type OrderInput = {
  customerName?: string;
  phone?: string;
  address?: string;
  deliveryMethod?: string;
  notes?: string;
  promoCode?: string;
  items?: Array<{ productId: string; quantity: number }>;
};

export async function POST(request: NextRequest) {
  if (!databaseConfigured() || !sql) {
    return NextResponse.json({ error: "Оформление заказов временно недоступно." }, { status: 503 });
  }
  let body: OrderInput;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Некорректный формат запроса." }, { status: 400 });
  }
  const customerName = body.customerName?.trim();
  const phone = body.phone?.trim();
  const address = body.address?.trim();
  const items = body.items ?? [];
  if (!customerName || !phone || !address || !Array.isArray(items) || items.length === 0 || items.length > 30) {
    return NextResponse.json({ error: "Заполните имя, телефон, адрес и добавьте товары." }, { status: 400 });
  }
  if (items.some(item => !/^[0-9a-f-]{36}$/i.test(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20)) {
    return NextResponse.json({ error: "Проверьте товары и их количество." }, { status: 400 });
  }
  try {
    const order = await sql.begin(async tx => {
      const ids = items.map(item => item.productId);
      const rows = await tx`SELECT id,name,price_uzs,stock_quantity FROM products WHERE id=ANY(${ids}::uuid[]) AND is_active=TRUE FOR UPDATE`;
      if (rows.length !== items.length) throw new Error("Один из товаров недоступен.");
      let subtotal = 0;
      const lines = items.map(item => {
        const product = rows.find(row => row.id === item.productId);
        if (!product) throw new Error("Товар не найден.");
        if (Number(product.stock_quantity) < item.quantity) throw new Error(`Недостаточно остатка: ${product.name}`);
        const price = Number(product.price_uzs);
        subtotal += price * item.quantity;
        return { product, quantity: item.quantity, price, lineTotal: price * item.quantity };
      });
      const [customer] = await tx`INSERT INTO customers(full_name,phone) VALUES(${customerName},${phone}) ON CONFLICT(phone) DO UPDATE SET full_name=EXCLUDED.full_name RETURNING id`;
      let discount=0;
      const promoCode=body.promoCode?.trim().toUpperCase()||null;
      if(promoCode){
        const [promo]=await tx`SELECT id,discount_percent FROM promo_codes WHERE code=${promoCode} AND is_active=TRUE AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW()) AND (usage_limit IS NULL OR usage_count<usage_limit) FOR UPDATE`;
        if(!promo)throw new Error("Промокод недействителен или уже использован.");
        discount=Math.floor(subtotal*Number(promo.discount_percent)/100);
        await tx`UPDATE promo_codes SET usage_count=usage_count+1 WHERE id=${promo.id}`;
      }
      const method=["courier","pickup","auto","air"].includes(body.deliveryMethod||"")?body.deliveryMethod!:"courier";
      const settingRows=await tx`SELECT key,value FROM store_settings WHERE key=ANY(ARRAY['delivery_courier_fee','delivery_pickup_fee','delivery_auto_fee','delivery_air_fee','free_delivery_from'])`;
      const settings=Object.fromEntries(settingRows.map(row=>[row.key,Number(row.value)]));
      const freeFrom=settings.free_delivery_from||0;
      const deliveryFee=freeFrom>0&&subtotal-discount>=freeFrom?0:(settings["delivery_"+method+"_fee"]||0);
      const total=subtotal-discount+deliveryFee;
      const [created] = await tx`INSERT INTO orders(customer_id,customer_name,phone,address,delivery_method,notes,subtotal_uzs,delivery_fee_uzs,discount_uzs,promo_code,total_uzs) VALUES(${customer.id},${customerName},${phone},${address},${method},${body.notes ?? ""},${subtotal},${deliveryFee},${discount},${promoCode},${total}) RETURNING id,order_number,total_uzs,status,discount_uzs,promo_code,delivery_fee_uzs`;
      for (const line of lines) {
        await tx`INSERT INTO order_items(order_id,product_id,product_name,unit_price_uzs,quantity,line_total_uzs) VALUES(${created.id},${line.product.id},${line.product.name},${line.price},${line.quantity},${line.lineTotal})`;
        await tx`UPDATE products SET stock_quantity=stock_quantity-${line.quantity},updated_at=NOW() WHERE id=${line.product.id}`;
      }
      return created;
    });
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Не удалось оформить заказ.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}