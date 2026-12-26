import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
export const runtime = "nodejs";
function safeEqual(a:string,b:string){const left=Buffer.from(a);const right=Buffer.from(b);return left.length===right.length&&timingSafeEqual(left,right);}
export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();
    const expectedEmail = process.env.ADMIN_EMAIL;
    const expectedPassword = process.env.ADMIN_PASSWORD;
    if (!expectedEmail || !expectedPassword || !process.env.AUTH_SECRET) {
      return NextResponse.json({ error: "Администратор ещё не настроен. Добавьте переменные окружения." }, { status: 503 });
    }
    if (typeof email !== "string" || typeof password !== "string" || email.toLowerCase() !== expectedEmail.toLowerCase() || !safeEqual(password,expectedPassword)) {
      return NextResponse.json({ error: "Неверный email или пароль." }, { status: 401 });
    }
    const token = await createSession(expectedEmail);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production",
      sameSite: "lax", path: "/", maxAge: 60 * 60 * 8,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Не удалось выполнить вход." }, { status: 400 });
  }
}