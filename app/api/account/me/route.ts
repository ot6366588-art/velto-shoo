import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getCustomerId, clearCustomerCookie } from "@/lib/customer-auth";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const id = getCustomerId(request);
  if (!id) return NextResponse.json({ authenticated: false });
  try {
    const r = await pool.query(
      `SELECT c.id,c.full_name,c.phone,c.telegram_username,
              (SELECT COUNT(*)::int FROM orders o WHERE o.customer_id=c.id) AS order_count
       FROM customers c
       WHERE c.id=$1 AND c.telegram_chat_id IS NOT NULL`,
      [id]
    );
    if (!r.rowCount) {
      const response=NextResponse.json({authenticated:false});
      clearCustomerCookie(response);
      return response;
    }
    return NextResponse.json({ authenticated: true, customer: r.rows[0] }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    console.error("Customer account lookup failed", error);
    return NextResponse.json({ error: "Не удалось загрузить аккаунт" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const id = getCustomerId(request);
  if (!id) return NextResponse.json({ error: "Сначала войдите в аккаунт" }, { status: 401 });
  try {
    const body = await request.json();
    const fullName = String(body.full_name || "").trim().replace(/\\s+/g, " ");
    const phone = String(body.phone || "").trim();
    const digits = phone.replace(/\\D/g, "");
    if (fullName.length < 2 || fullName.length > 100) {
      return NextResponse.json({ error: "Укажите имя от 2 до 100 символов" }, { status: 400 });
    }
    if (digits.length < 9 || digits.length > 15) {
      return NextResponse.json({ error: "Проверьте номер телефона" }, { status: 400 });
    }
    const updated = await pool.query(
      `UPDATE customers
       SET full_name=$2, phone=$3
       WHERE id=$1 AND telegram_chat_id IS NOT NULL
       RETURNING id,full_name,phone,telegram_username`,
      [id, fullName, phone]
    );
    if (!updated.rowCount) return NextResponse.json({ error: "Аккаунт не найден" }, { status: 404 });
    return NextResponse.json({ success: true, customer: updated.rows[0] }, {
      headers: { "Cache-Control": "no-store, max-age=0" }
    });
  } catch (error) {
    console.error("Customer profile update failed", error);
    return NextResponse.json({ error: "Не удалось сохранить профиль" }, { status: 500 });
  }
}
