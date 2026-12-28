import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const botUsername = (process.env.TELEGRAM_REGISTER_BOT_USERNAME || "Velto_register_bot").replace(/^@/, "");
  const botToken = process.env.TELEGRAM_REGISTER_BOT_TOKEN;
  const webhookSecret = process.env.TELEGRAM_REGISTER_WEBHOOK_SECRET;

  if (!botToken || !webhookSecret) {
    return NextResponse.json({ error: "Регистрационный Telegram-бот ещё не настроен" }, { status: 503 });
  }

  try {
    // Ensure Telegram always points the registration bot to this Cloudflare storefront.
    const webhookUrl = new URL("/api/telegram/register/webhook", new URL(request.url).origin).toString();
    const webhookResponse = await fetch("https://api.telegram.org/bot" + botToken + "/setWebhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: webhookSecret,
        allowed_updates: ["message"],
        drop_pending_updates: false
      })
    });
    const webhookResult = await webhookResponse.json();
    if (!webhookResponse.ok || !webhookResult.ok) {
      console.error("Registration bot webhook setup failed", webhookResult);
      return NextResponse.json({ error: "Не удалось подключить Telegram-бота. Проверьте токен бота." }, { status: 502 });
    }

    const token = randomBytes(24).toString("base64url");
    const hash = createHash("sha256").update(token).digest("hex");
    await pool.query(
      "INSERT INTO telegram_link_tokens(token_hash,expires_at) VALUES($1,NOW()+INTERVAL '10 minutes')",
      [hash]
    );
    return NextResponse.json({
      url: "https://t.me/" + botUsername + "?start=link_" + token,
      token,
      expiresIn: 600
    });
  } catch (error) {
    console.error("Telegram link creation failed", error);
    return NextResponse.json({ error: "Не удалось начать подключение Telegram" }, { status: 500 });
  }
}
