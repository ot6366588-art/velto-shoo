import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { isAdminSession } from "@/lib/admin-auth";

export const runtime = "nodejs";

function validSetupSecret(request: NextRequest, expected: string) {
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const token = process.env.TELEGRAM_REGISTER_BOT_TOKEN;
  const secret = process.env.TELEGRAM_REGISTER_WEBHOOK_SECRET;
  if (!token || !secret) {
    return NextResponse.json({ error: "Registration bot is not configured" }, { status: 503 });
  }
  const adminSession = isAdminSession(request.cookies.get("velto_admin")?.value);
  if (!validSetupSecret(request, secret) && !adminSession) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const webhookUrl = new URL("/api/telegram/register/webhook", new URL(request.url).origin).toString();
  try {
    const telegramResponse = await fetch("https://api.telegram.org/bot" + token + "/setWebhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secret,
        allowed_updates: ["message", "callback_query"],
        drop_pending_updates: false
      })
    });
    const result = await telegramResponse.json();
    if (!telegramResponse.ok || !result.ok) {
      console.error("Registration bot setWebhook failed", result);
      return NextResponse.json({ error: "Telegram rejected webhook configuration" }, { status: 502 });
    }
    return NextResponse.json({ ok: true, webhookUrl, description: result.description || "Webhook registered" });
  } catch (error) {
    console.error("Registration bot webhook setup failed", error);
    return NextResponse.json({ error: "Could not register registration bot webhook" }, { status: 502 });
  }
}
