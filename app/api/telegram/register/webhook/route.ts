import { NextRequest, NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

type Message = {
  text?: string;
  chat?: { id: number };
  from?: { id: number; first_name?: string; last_name?: string; username?: string };
  contact?: { phone_number?: string; user_id?: number };
};

async function send(chatId: number | string, text: string, reply_markup?: unknown) {
  const token = process.env.TELEGRAM_REGISTER_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_REGISTER_BOT_TOKEN missing");
  const response = await fetch("https://api.telegram.org/bot" + token + "/sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, ...(reply_markup ? { reply_markup } : {}) })
  });
  if (!response.ok) console.error("Registration bot sendMessage failed", await response.text());
}

function authorized(request: NextRequest) {
  const expected = process.env.TELEGRAM_REGISTER_WEBHOOK_SECRET || "";
  const supplied = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.TELEGRAM_REGISTER_BOT_TOKEN) {
    return NextResponse.json({ error: "Registration bot is not configured" }, { status: 503 });
  }

  try {
    const update = await request.json();
    const callback = update.callback_query;
    if (callback) {
      const adminChat = process.env.TELEGRAM_ADMIN_CHAT_ID;
      const token = process.env.TELEGRAM_REGISTER_BOT_TOKEN;
      const chatId = callback.message?.chat?.id;
      if (!adminChat || !token || String(callback.from?.id) !== adminChat || String(chatId) !== adminChat) {
        if (token) await fetch("https://api.telegram.org/bot" + token + "/answerCallbackQuery", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({callback_query_id:callback.id,text:"Нет доступа к управлению заказами.",show_alert:true})});
        return NextResponse.json({ ok: true });
      }
      const parts = String(callback.data || "").split(":");
      const action = parts[0], orderId = parts[1];
      if (!["confirm","reject"].includes(action) || !/^[0-9a-f-]{36}$/i.test(orderId || "")) return NextResponse.json({ ok: true });
      const nextStatus = action === "confirm" ? "processing" : "cancelled";
      const result = await pool.query("UPDATE orders SET status=$1,updated_at=NOW() WHERE id=$2 AND status='new' RETURNING order_number,customer_id", [nextStatus, orderId]);
      const answer = result.rowCount ? (action === "confirm" ? "Заказ подтверждён" : "Заказ отклонён") : "Заказ уже обработан или не найден";
      await fetch("https://api.telegram.org/bot" + token + "/answerCallbackQuery", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({callback_query_id:callback.id,text:answer,show_alert:true})});
      if (result.rowCount) {
        if (callback.message?.message_id) await fetch("https://api.telegram.org/bot" + token + "/editMessageReplyMarkup", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chatId,message_id:callback.message.message_id,reply_markup:{inline_keyboard:[]}})});
        const order = result.rows[0];
        await send(adminChat, (action === "confirm" ? "✅ Заказ №" : "❌ Заказ №") + order.order_number + (action === "confirm" ? " подтверждён и передан в обработку." : " отклонён."));
        const linked = await pool.query("SELECT telegram_chat_id FROM customers WHERE id=$1 AND telegram_chat_id IS NOT NULL", [order.customer_id]);
        if (linked.rows[0]?.telegram_chat_id) await send(linked.rows[0].telegram_chat_id, action === "confirm" ? "✅ Ваш заказ №" + order.order_number + " подтверждён и передан в обработку." : "❌ Ваш заказ №" + order.order_number + " отклонён. Свяжитесь с администратором VELTO.SHOP.");
      }
      return NextResponse.json({ ok: true });
    }

    const message: Message | undefined = update.message;
    if (!message?.chat?.id || !message.from?.id) return NextResponse.json({ ok: true });

    const chatId = message.chat.id;
    const from = message.from;

    if (message.text?.startsWith("/start")) {
      const payload = message.text.trim().split(/\s+/)[1] || "";
      if (!payload.startsWith("link_")) {
        await send(chatId,
          "Здравствуйте! Это официальный бот регистрации VELTO.SHOP. Чтобы создать аккаунт, откройте профиль на сайте и нажмите «Создать аккаунт»."
        );
        return NextResponse.json({ ok: true });
      }

      const raw = payload.slice(5);
      if (!/^[A-Za-z0-9_-]{20,100}$/.test(raw)) {
        await send(chatId, "Ссылка подключения недействительна. Вернитесь на сайт и начните регистрацию заново.");
        return NextResponse.json({ ok: true });
      }

      const hash = createHash("sha256").update(raw).digest("hex");
      const linked = await pool.query(
        "UPDATE telegram_link_tokens SET telegram_user_id=$2,telegram_chat_id=$3 WHERE token_hash=$1 AND used_at IS NULL AND expires_at>NOW() RETURNING id",
        [hash, String(from.id), String(chatId)]
      );
      if (!linked.rowCount) {
        await send(chatId, "Ссылка устарела или уже использована. На сайте VELTO.SHOP нажмите «Создать аккаунт» ещё раз.");
        return NextResponse.json({ ok: true });
      }

      await send(chatId,
        "Добро пожаловать в VELTO.SHOP! Для подтверждения аккаунта отправьте свой номер телефона кнопкой ниже.",
        { keyboard: [[{ text: "📱 Поделиться моим номером", request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }
      );
      return NextResponse.json({ ok: true });
    }

    if (message.contact) {
      if (message.contact.user_id !== from.id) {
        await send(chatId, "Отправьте только собственный номер через кнопку «Поделиться моим номером».");
        return NextResponse.json({ ok: true });
      }

      const phone = String(message.contact.phone_number || "").trim().slice(0, 40);
      if (!phone) {
        await send(chatId, "Не удалось прочитать номер. Попробуйте ещё раз.");
        return NextResponse.json({ ok: true });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const pending = await client.query(
          "SELECT id FROM telegram_link_tokens WHERE telegram_user_id=$1 AND telegram_chat_id=$2 AND used_at IS NULL AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
          [String(from.id), String(chatId)]
        );
        if (!pending.rowCount) {
          await client.query("ROLLBACK");
          await send(chatId, "Ссылка подключения истекла. Вернитесь на сайт и начните регистрацию заново.");
          return NextResponse.json({ ok: true });
        }

        const existing = await client.query(
          "SELECT id,telegram_chat_id FROM customers WHERE regexp_replace(phone,'\\D','','g')=regexp_replace($1,'\\D','','g') LIMIT 1 FOR UPDATE",
          [phone]
        );
        if (existing.rowCount && existing.rows[0].telegram_chat_id && existing.rows[0].telegram_chat_id !== String(chatId)) {
          await client.query("ROLLBACK");
          await send(chatId, "Этот номер уже связан с другим Telegram. Обратитесь в поддержку VELTO.SHOP.");
          return NextResponse.json({ ok: true });
        }

        const fullName = [from.first_name, from.last_name].filter(Boolean).join(" ") || "Клиент VELTO.SHOP";
        const customer = existing.rowCount
          ? await client.query(
              "UPDATE customers SET telegram_chat_id=$2,telegram_username=$3 WHERE id=$1 RETURNING id",
              [existing.rows[0].id, String(chatId), from.username || null]
            )
          : await client.query(
              "INSERT INTO customers(full_name,phone,telegram_chat_id,telegram_username) VALUES($1,$2,$3,$4) RETURNING id",
              [fullName, phone, String(chatId), from.username || null]
            );

        await client.query("UPDATE telegram_link_tokens SET customer_id=$1,used_at=NOW() WHERE id=$2",
          [customer.rows[0].id, pending.rows[0].id]);
        await client.query("COMMIT");

        await send(chatId,
          "✅ Аккаунт VELTO.SHOP создан и Telegram подключён! Теперь сюда будут приходить уведомления о ваших заказах. Вернитесь на сайт — подключение завершится автоматически.",
          { remove_keyboard: true }
        );
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error("Registration bot contact linking failed", error);
        await send(chatId, "Не удалось создать аккаунт. Попробуйте позже или обратитесь в поддержку.");
      } finally {
        await client.release();
      }
      return NextResponse.json({ ok: true });
    }

    await send(chatId, "Чтобы создать аккаунт, откройте VELTO.SHOP → Профиль → «Создать аккаунт».");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Registration bot webhook failed", error);
    return NextResponse.json({ ok: true });
  }
}
