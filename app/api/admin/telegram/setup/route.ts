import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!token || !secret) {
    return NextResponse.json({
      error: "Добавь TELEGRAM_BOT_TOKEN и TELEGRAM_WEBHOOK_SECRET в Cloudflare Worker Secrets",
    }, { status: 503 });
  }

  const webhookUrl = new URL("/api/telegram/webhook", request.url).toString();
  try {
    const response = await fetch("https://api.telegram.org/bot" + token + "/setWebhook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secret,
        allowed_updates: ["message"],
        drop_pending_updates: false,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      return NextResponse.json({ error: data.description || "Telegram не принял webhook" }, { status: 502 });
    }
    return NextResponse.json({ ok: true, description: "Telegram webhook подключён" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Не удалось подключить Telegram" }, { status: 502 });
  }
}
