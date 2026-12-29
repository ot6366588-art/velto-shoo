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
      const token = process.env.TELEGRAM_REGISTER_BOT_TOKEN!;
      const chatId = callback.message?.chat?.id;
      const isAdmin = !!adminChat && String(callback.from?.id) === adminChat && String(chatId) === adminChat;
      const answerCallback = async (text: string, showAlert = true) => {
        const response = await fetch("https://api.telegram.org/bot" + token + "/answerCallbackQuery", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ callback_query_id: callback.id, text, show_alert: showAlert })
        });
        if (!response.ok) console.error("Telegram answerCallbackQuery failed", await response.text());
      };
      if (!isAdmin) {
        await answerCallback("Нет доступа к управлению заказами.");
        return NextResponse.json({ ok: true });
      }

      const parts = String(callback.data || "").split(":");
      const cargoAction = parts[0], cargoOrderId = parts[1];
      if (["cargo_approve", "cargo_reject"].includes(cargoAction)) {
        if (!/^[0-9a-f-]{36}$/i.test(cargoOrderId || "")) {
          await answerCallback("Некорректный номер заказа.");
          return NextResponse.json({ ok: true });
        }
        const cargoPaid = cargoAction === "cargo_approve";
        const cargoStatus = cargoPaid ? "paid" : "rejected";
        const cargoResult = await pool.query(
          "UPDATE orders SET cargo_payment_status=$1,updated_at=NOW() WHERE id=$2 AND cargo_fee_uzs>0 AND cargo_payment_status='pending_review' RETURNING order_number,customer_id,cargo_fee_uzs",
          [cargoStatus, cargoOrderId]
        );
        if (!cargoResult.rowCount) {
          const existingCargo = await pool.query(
            "SELECT order_number,cargo_payment_status FROM orders WHERE id=$1",
            [cargoOrderId]
          );
          await answerCallback(existingCargo.rowCount
            ? "Чек за карго уже обработан или заказ не ожидает проверки."
            : "Заказ не найден.");
          return NextResponse.json({ ok: true });
        }
        const cargoOrder = cargoResult.rows[0];
        await answerCallback(cargoPaid
          ? "Оплата карго подтверждена."
          : "Оплата карго отклонена.");
        if (callback.message?.message_id) {
          const edit = await fetch("https://api.telegram.org/bot" + token + "/editMessageReplyMarkup", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, message_id: callback.message.message_id, reply_markup: { inline_keyboard: [] } })
          });
          if (!edit.ok) console.error("Telegram remove cargo buttons failed", await edit.text());
        }
        await send(adminChat!, cargoPaid
          ? "✅ Оплата карго по заказу №" + cargoOrder.order_number + " подтверждена."
          : "❌ Оплата карго по заказу №" + cargoOrder.order_number + " отклонена.");
        const cargoCustomer = await pool.query(
          "SELECT telegram_chat_id FROM customers WHERE id=$1 AND telegram_chat_id IS NOT NULL",
          [cargoOrder.customer_id]
        );
        if (cargoCustomer.rows[0]?.telegram_chat_id) {
          await send(cargoCustomer.rows[0].telegram_chat_id, cargoPaid
            ? "✅ Оплата карго по заказу №" + cargoOrder.order_number + " подтверждена. Спасибо!"
            : "❌ Чек за карго по заказу №" + cargoOrder.order_number + " отклонён. Пожалуйста, свяжитесь с администратором VELTO.SHOP.");
        }
        return NextResponse.json({ ok: true });
      }
      const action = parts[0], orderId = parts[1];
      if (!["confirm", "reject", "payment_approve", "payment_reject"].includes(action) || !/^[0-9a-f-]{36}$/i.test(orderId || "")) {
        await answerCallback("Неизвестное действие.");
        return NextResponse.json({ ok: true });
      }

      // Telegram buttons review the uploaded payment receipt, not just the order workflow.
      // Approval marks payment paid and moves the order into processing; rejection marks
      // the receipt rejected and cancels the order so both storefront and admin read one DB state.
      const approved = action === "confirm" || action === "payment_approve";
      const nextPaymentStatus = approved ? "paid" : "rejected";
      const nextOrderStatus = approved ? "processing" : "cancelled";
      const result = await pool.query(
        "UPDATE orders SET payment_status=$1,status=$2,updated_at=NOW() WHERE id=$3 AND payment_status='pending_review' AND status='new' RETURNING order_number,customer_id",
        [nextPaymentStatus, nextOrderStatus, orderId]
      );

      if (!result.rowCount) {
        const existing = await pool.query("SELECT order_number,payment_status,status FROM orders WHERE id=$1", [orderId]);
        await answerCallback(existing.rowCount
          ? "Заказ уже обработан: " + (existing.rows[0].payment_status || existing.rows[0].status)
          : "Заказ не найден.");
        return NextResponse.json({ ok: true });
      }

      const order = result.rows[0];
      await answerCallback(approved ? "Чек подтверждён. Заказ передан в обработку." : "Чек отклонён. Заказ отменён.");
      if (callback.message?.message_id) {
        const edit = await fetch("https://api.telegram.org/bot" + token + "/editMessageReplyMarkup", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, message_id: callback.message.message_id, reply_markup: { inline_keyboard: [] } })
        });
        if (!edit.ok) console.error("Telegram remove order buttons failed", await edit.text());
      }

      const adminText = approved
        ? "✅ Чек по заказу №" + order.order_number + " подтверждён. Оплата отмечена как оплаченная, заказ передан в обработку."
        : "❌ Чек по заказу №" + order.order_number + " отклонён. Заказ отменён.";
      await send(adminChat!, adminText);

      const linked = await pool.query(
        "SELECT telegram_chat_id FROM customers WHERE id=$1 AND telegram_chat_id IS NOT NULL",
        [order.customer_id]
      );
      if (linked.rows[0]?.telegram_chat_id) {
        await send(linked.rows[0].telegram_chat_id, approved
          ? "✅ Оплата по заказу №" + order.order_number + " подтверждена! Ваш заказ передан в обработку. Статус уже обновлён в личном кабинете VELTO.SHOP."
          : "❌ К сожалению, чек по заказу №" + order.order_number + " отклонён. Заказ отменён. Пожалуйста, свяжитесь с администратором VELTO.SHOP.");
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
