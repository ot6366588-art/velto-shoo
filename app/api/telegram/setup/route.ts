import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";

function validSetupSecret(request: NextRequest, expected: string) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * One-time/manual webhook registration endpoint.
 * Protect it with the same high-entropy secret configured as TELEGRAM_WEBHOOK_SECRET.
 */
export async function POST(request: NextRequest) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) {
    return NextResponse.json({ error: "Telegram bot is not configured" }, { status: 503 });
  }
  if (!validSetupSecret(request, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const origin = new URL(request.url).origin;
  const webhookUrl = origin + "/api/telegram/webhook";
  try {
    const telegramResponse = await fetch("https://api.telegram.org/bot" + token + "/setWebhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secret,
        allowed_updates: ["message"],
        drop_pending_updates: false
      })
    });
    const result = await telegramResponse.json();
    if (!telegramResponse.ok || !result.ok) {
      console.error("Telegram setWebhook failed", result);
      return NextResponse.json({ error: "Telegram rejected webhook configuration" }, { status: 502 });
    }
    return NextResponse.json({ ok: true, webhookUrl, description: result.description || "Webhook registered" });
  } catch (error) {
    console.error("Telegram webhook registration failed", error);
    return NextResponse.json({ error: "Could not register Telegram webhook" }, { status: 502 });
  }
}
