import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId } from "@/lib/customer-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const customerId = getCustomerId(request);
  if (!customerId) return NextResponse.json({ error: "Войдите в профиль, чтобы обменять VLT" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const reward = String(body.reward || "");
  if (reward !== "promo" && reward !== "gift") return NextResponse.json({ error: "Неизвестная награда" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [customerId]);
    const balanceResult = await client.query(
      "SELECT COALESCE(SUM(amount),0)::int AS balance FROM customer_vlt_ledger WHERE customer_id=$1",
      [customerId]
    );
    const balance = Number(balanceResult.rows[0]?.balance || 0);
    if (reward === "gift") {
      if (balance < 1000) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Для подарка нужно накопить 1 000 VLT" }, { status: 400 });
      }
      const existing = await client.query(
        "SELECT id,status FROM customer_gift_redemptions WHERE customer_id=$1 AND status IN ('new','preparing','sent') ORDER BY created_at DESC LIMIT 1",
        [customerId]
      );
      if (existing.rowCount) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "У вас уже есть активная заявка на подарок", requestId: existing.rows[0].id }, { status: 409 });
      }
      const request = await client.query(
        "INSERT INTO customer_gift_redemptions(customer_id) VALUES($1) RETURNING id",
        [customerId]
      );
      await client.query(
        "INSERT INTO customer_vlt_ledger(customer_id,amount,reason) VALUES($1,-1000,$2)",
        [customerId, "Обмен 1 000 VLT на подарок-сюрприз"]
      );
      await client.query("COMMIT");
      // Notify the administrator after the redemption is safely committed.
      const customerInfo = await pool.query(
        "SELECT full_name,phone,telegram_username FROM customers WHERE id=$1",
        [customerId]
      );
      const botToken = process.env.TELEGRAM_REGISTER_BOT_TOKEN;
      const adminChat = process.env.TELEGRAM_ADMIN_CHAT_ID;
      if (botToken && adminChat) {
        const customer = customerInfo.rows[0] || {};
        const message = "🎁 НОВАЯ ЗАЯВКА НА ПОДАРОК VELTO.SHOP\\n\\nКлиент: " + (customer.full_name || "—") +
          "\\nТелефон: " + (customer.phone || "—") +
          (customer.telegram_username ? "\\nTelegram: @" + customer.telegram_username : "") +
          "\\nСписано: 1 000 VLT\\nЗаявка: " + request.rows[0].id +
          "\\n\\nОткройте раздел «Заказы» в админ-панели для обработки подарка.";
        try {
          const response = await fetch("https://api.telegram.org/bot" + botToken + "/sendMessage", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: adminChat, text: message })
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || !result.ok) console.error("Telegram gift request notification failed", result);
        } catch (error) {
          console.error("Telegram gift request notification failed", error);
        }
      } else {
        console.error("Telegram gift notification skipped: bot token or admin chat is missing");
      }
      return NextResponse.json({ success: true, reward: "gift", requestId: request.rows[0].id, balance: balance - 1000, message: "Заявка на подарок создана" });
    }

    if (balance < 500) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Для обмена нужно накопить 500 VLT" }, { status: 400 });
    }

    let code = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      code = "VLT20-" + randomBytes(4).toString("hex").toUpperCase();
      const exists = await client.query("SELECT 1 FROM promo_codes WHERE upper(code)=upper($1)", [code]);
      if (!exists.rowCount) break;
      code = "";
    }
    if (!code) throw new Error("Не удалось создать уникальный промокод");

    await client.query(
      "INSERT INTO promo_codes(code,discount_percent,is_active,starts_at,usage_limit,usage_count) VALUES($1,20,true,NOW(),1,0)",
      [code]
    );
    await client.query(
      "INSERT INTO customer_vlt_ledger(customer_id,amount,reason) VALUES($1,-500,$2)",
      [customerId, "Обмен 500 VLT на промокод 20%"]
    );
    const nextBalance = balance - 500;
    await client.query("COMMIT");
    return NextResponse.json({ success: true, code, discountPercent: 20, usageLimit: 1, balance: nextBalance });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("VELTO COIN redemption failed", error);
    return NextResponse.json({ error: "Не удалось выполнить обмен. VLT не списаны." }, { status: 500 });
  } finally {
    client.release();
  }
}
