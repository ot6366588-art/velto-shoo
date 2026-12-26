import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const { email, password } = await request.json();
    const expectedEmail = process.env.ADMIN_EMAIL;
    const passwordHash = process.env.ADMIN_PASSWORD_HASH;
    if (!expectedEmail || !passwordHash || !process.env.AUTH_SECRET) {
      return NextResponse.json({ error: "Администратор ещё не настроен. Добавьте переменные окружения." }, { status: 503 });
    }
    if (typeof email !== "string" || typeof password !== "string" || email.toLowerCase() !== expectedEmail.toLowerCase()) {
      return NextResponse.json({ error: "Неверный email или пароль." }, { status: 401 });
    }
    const valid = await bcrypt.compare(password, passwordHash);
    if (!valid) return NextResponse.json({ error: "Неверный email или пароль." }, { status: 401 });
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