import { NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { pool } from "@/lib/db";
export const runtime = "nodejs";
export async function POST() {
  if (!process.env.TELEGRAM_BOT_USERNAME) return NextResponse.json({ error: "Telegram bot is not configured" }, { status: 503 });
  try {
    const token = randomBytes(24).toString("base64url");
    const hash = createHash("sha256").update(token).digest("hex");
    await pool.query("INSERT INTO telegram_link_tokens(token_hash,expires_at) VALUES($1,NOW()+INTERVAL '10 minutes')", [hash]);
    return NextResponse.json({ url: "https://t.me/" + process.env.TELEGRAM_BOT_USERNAME.replace(/^@/,"") + "?start=link_" + token, token, expiresIn: 600 });
  } catch (error) {
    console.error("Telegram link creation failed", error);
    return NextResponse.json({ error: "Не удалось начать подключение Telegram" }, { status: 500 });
  }
}
