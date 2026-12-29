import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request); if (denied) return denied;
  const resource = new URL(request.url).searchParams.get("resource") || "summary";
  try {
    if (resource === "categories") {
      const r = await pool.query("SELECT id,name,slug,sort_order,is_active FROM categories ORDER BY sort_order,name");
      return NextResponse.json(r.rows);
    }
    if (resource === "promos") {
      const r = await pool.query("SELECT id,code,discount_percent,is_active,starts_at,ends_at,usage_limit,usage_count FROM promo_codes ORDER BY created_at DESC");
      return NextResponse.json(r.rows);
    }
    if (resource === "reviews") {
      const r = await pool.query("SELECT r.id,r.rating,r.review_text,r.created_at,r.customer_phone,p.name AS product_name,o.order_number FROM product_reviews r JOIN products p ON p.id=r.product_id JOIN orders o ON o.id=r.order_id ORDER BY r.created_at DESC LIMIT 100");
      return NextResponse.json(r.rows);
    }
    if (resource === "customers") {
      const r = await pool.query("SELECT c.id,c.full_name,c.phone,c.email,c.telegram_username,c.created_at,COUNT(o.id)::int AS orders_count,COALESCE(SUM(o.total_uzs) FILTER(WHERE o.status<>'cancelled'),0)::bigint AS spent_uzs,COALESCE(v.balance,0)::int AS vlt_balance FROM customers c LEFT JOIN orders o ON o.customer_id=c.id LEFT JOIN LATERAL (SELECT SUM(amount) AS balance FROM customer_vlt_ledger WHERE customer_id=c.id) v ON true GROUP BY c.id,v.balance ORDER BY c.created_at DESC LIMIT 200");
      return NextResponse.json(r.rows);
    }
    if (resource === "settings") {
      const r = await pool.query("SELECT key,value FROM store_settings ORDER BY key");
      return NextResponse.json(Object.fromEntries(r.rows.map(x => [x.key,x.value])));
    }
    const [products,orders,rev] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE is_active AND is_published)::int AS published,COUNT(*) FILTER(WHERE stock_quantity<=2 AND product_mode='IN_STOCK' AND is_active)::int AS low_stock FROM products"),
      pool.query("SELECT COUNT(*)::int AS total,COUNT(*) FILTER(WHERE status='new')::int AS new,COUNT(*) FILTER(WHERE status='processing')::int AS processing,COALESCE(SUM(total_uzs) FILTER(WHERE status<>'cancelled'),0)::bigint AS revenue FROM orders"),
      pool.query("SELECT COUNT(*)::int AS total,COALESCE(AVG(rating),0)::numeric(3,2) AS average FROM product_reviews")
    ]);
    return NextResponse.json({products:products.rows[0],orders:orders.rows[0],reviews:rev.rows[0]});
  } catch (error) {
    console.error("Admin management GET failed", error);
    return NextResponse.json({error:"Не удалось загрузить данные раздела"},{status:500});
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request); if (denied) return denied;
  try {
    const body = await request.json();
    if (body.resource === "customerCoins") {
      const customerId = String(body.customerId || "");
      const target = Number(body.balance);
      if (!customerId || !Number.isInteger(target) || target < 0 || target > 100000000) {
        return NextResponse.json({error:"Укажите корректный баланс VLT"},{status:400});
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[customerId]);
        const customer = await client.query("SELECT id FROM customers WHERE id=$1 FOR UPDATE",[customerId]);
        if (!customer.rowCount) { await client.query("ROLLBACK"); return NextResponse.json({error:"Клиент не найден"},{status:404}); }
        const current = await client.query("SELECT COALESCE(SUM(amount),0)::int AS balance FROM customer_vlt_ledger WHERE customer_id=$1",[customerId]);
        const delta = target - Number(current.rows[0]?.balance || 0);
        if (delta !== 0) await client.query("INSERT INTO customer_vlt_ledger(customer_id,amount,reason) VALUES($1,$2,$3)",[customerId,delta,"Ручная корректировка VELTO COIN администратором"]);
        await client.query("COMMIT");
        return NextResponse.json({success:true,balance:target,adjustment:delta});
      } catch (error) {
        await client.query("ROLLBACK").catch(()=>undefined);
        throw error;
      } finally { client.release(); }
    }
    if (body.resource === "customerCoins") {
      const customerId = String(body.customerId || "");
      const amount = Number(body.amount);
      if (!customerId || !Number.isSafeInteger(amount) || amount <= 0 || amount > 100000000) {
        return NextResponse.json({error:"Введите положительное целое количество VLT для пополнения"},{status:400});
      }
      const customer = await pool.query("SELECT id FROM customers WHERE id=$1",[customerId]);
      if (!customer.rowCount) return NextResponse.json({error:"Клиент не найден"},{status:404});
      const result = await pool.query(
        "INSERT INTO customer_vlt_ledger(customer_id,amount,reason) VALUES($1,$2,$3) RETURNING amount,reason,created_at",
        [customerId,amount,"Подарок от VELTO"]
      );
      const balance = await pool.query("SELECT COALESCE(SUM(amount),0)::int AS balance FROM customer_vlt_ledger WHERE customer_id=$1",[customerId]);
      return NextResponse.json({success:true,credited:amount,balance:balance.rows[0].balance,entry:result.rows[0]});
    }
    if (body.resource === "category") {
      const name = String(body.name ?? "").trim().slice(0,80);
      if (!name) return NextResponse.json({error:"Укажи название категории"},{status:400});
      const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9а-яё]+/gi,"-").replace(/^-|-$/g,"") + "-" + Math.random().toString(36).slice(2,7);
      const r = await pool.query("INSERT INTO categories(name,slug,sort_order) VALUES($1,$2,$3) RETURNING id,name,slug,sort_order,is_active",[name,slug,Number(body.sortOrder)||0]);
      return NextResponse.json(r.rows[0],{status:201});
    }
    if (body.resource === "promo") {
      const code = String(body.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,40);
      const discount = Math.round(Number(body.discountPercent));
      if (!code || discount<1 || discount>90) return NextResponse.json({error:"Проверь код и скидку (1–90%)"},{status:400});
      const r = await pool.query("INSERT INTO promo_codes(code,discount_percent,is_active,starts_at,ends_at,usage_limit) VALUES($1,$2,true,$3,$4,$5) RETURNING *",[code,discount,body.startsAt||null,body.endsAt||null,body.usageLimit?Math.max(1,Number(body.usageLimit)):null]);
      return NextResponse.json(r.rows[0],{status:201});
    }
    if (body.resource === "setting") {
      const key = String(body.key ?? "").trim().slice(0,80);
      if (!key) return NextResponse.json({error:"Не указано имя настройки"},{status:400});
      const r = await pool.query("INSERT INTO store_settings(key,value,updated_at) VALUES($1,$2::jsonb,NOW()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW() RETURNING key,value",[key,JSON.stringify(body.value ?? {})]);
      return NextResponse.json(r.rows[0]);
    }
    return NextResponse.json({error:"Неизвестный тип данных"},{status:400});
  } catch (error) {
    console.error("Admin management POST failed",error);
    return NextResponse.json({error:"Не удалось сохранить данные. Возможно, такое название или код уже существует."},{status:400});
  }
}

export async function PATCH(request: NextRequest) {
  const denied = requireAdmin(request); if (denied) return denied;
  try {
    const body = await request.json();
    if (body.resource === "customerCoins") {
      const customerId = String(body.customerId || "");
      const amount = Number(body.amount);
      if (!customerId || !Number.isSafeInteger(amount) || amount <= 0 || amount > 100000000) {
        return NextResponse.json({error:"Введите положительное целое количество VLT для пополнения"},{status:400});
      }
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const customer = await client.query("SELECT id FROM customers WHERE id=$1 FOR UPDATE",[customerId]);
        if (!customer.rowCount) {
          await client.query("ROLLBACK");
          return NextResponse.json({error:"Клиент не найден"},{status:404});
        }
        const entry = await client.query(
          "INSERT INTO customer_vlt_ledger(customer_id,amount,reason) VALUES($1,$2,$3) RETURNING amount,reason,created_at",
          [customerId,amount,"Подарок от VELTO"]
        );
        const balance = await client.query(
          "SELECT COALESCE(SUM(amount),0)::int AS balance FROM customer_vlt_ledger WHERE customer_id=$1",
          [customerId]
        );
        await client.query("COMMIT");
        return NextResponse.json({success:true,credited:amount,balance:balance.rows[0].balance,entry:entry.rows[0]});
      } catch (error) {
        await client.query("ROLLBACK").catch(()=>undefined);
        throw error;
      } finally {
        client.release();
      }
    }
    if (body.resource === "category") {
      const r = await pool.query("UPDATE categories SET name=COALESCE($2,name),sort_order=COALESCE($3,sort_order),is_active=COALESCE($4,is_active) WHERE id=$1 RETURNING id,name,slug,sort_order,is_active",[body.id,String(body.name??"").trim()||null,body.sortOrder==null?null:Number(body.sortOrder),body.isActive??null]);
      if (!r.rowCount) return NextResponse.json({error:"Категория не найдена"},{status:404});
      return NextResponse.json(r.rows[0]);
    }
    if (body.resource === "promo") {
      const r = await pool.query("UPDATE promo_codes SET is_active=COALESCE($2,is_active),discount_percent=COALESCE($3,discount_percent),ends_at=COALESCE($4,ends_at),usage_limit=COALESCE($5,usage_limit) WHERE id=$1 RETURNING *",[body.id,body.isActive??null,body.discountPercent==null?null:Number(body.discountPercent),body.endsAt??null,body.usageLimit==null?null:Number(body.usageLimit)]);
      if (!r.rowCount) return NextResponse.json({error:"Промокод не найден"},{status:404});
      return NextResponse.json(r.rows[0]);
    }
    return NextResponse.json({error:"Неизвестный тип данных"},{status:400});
  } catch (error) {
    console.error("Admin management PATCH failed",error);
    return NextResponse.json({error:"Не удалось обновить данные"},{status:400});
  }
}

export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request); if (denied) return denied;
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource");
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({error:"Не указан идентификатор"},{status:400});
  try {
    if (resource === "category") {
      const r = await pool.query("UPDATE categories SET is_active=false WHERE id=$1 RETURNING id",[id]);
      if (!r.rowCount) return NextResponse.json({error:"Категория не найдена"},{status:404});
      return NextResponse.json({ok:true});
    }
    if (resource === "promo") {
      const r = await pool.query("UPDATE promo_codes SET is_active=false WHERE id=$1 RETURNING id",[id]);
      if (!r.rowCount) return NextResponse.json({error:"Промокод не найден"},{status:404});
      return NextResponse.json({ok:true});
    }
    return NextResponse.json({error:"Неизвестный тип данных"},{status:400});
  } catch (error) {
    console.error("Admin management DELETE failed",error);
    return NextResponse.json({error:"Не удалось выполнить действие"},{status:500});
  }
}