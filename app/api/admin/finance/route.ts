import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request); if (denied) return denied;
  try {
    const [entries, totals, monthly] = await Promise.all([
      pool.query("SELECT id,entry_type,amount_uzs,description,created_at FROM admin_finance_entries ORDER BY created_at DESC,id DESC LIMIT 250"),
      pool.query("SELECT COALESCE(SUM(amount_uzs) FILTER (WHERE entry_type='income'),0)::bigint AS income, COALESCE(SUM(amount_uzs) FILTER (WHERE entry_type='expense'),0)::bigint AS expenses FROM admin_finance_entries"),
      pool.query("SELECT TO_CHAR(DATE_TRUNC('month',created_at),'YYYY-MM') AS month, COALESCE(SUM(amount_uzs) FILTER (WHERE entry_type='income'),0)::bigint AS income, COALESCE(SUM(amount_uzs) FILTER (WHERE entry_type='expense'),0)::bigint AS expenses FROM admin_finance_entries WHERE created_at >= DATE_TRUNC('month',NOW()) - INTERVAL '11 months' GROUP BY DATE_TRUNC('month',created_at) ORDER BY DATE_TRUNC('month',created_at)")
    ]);
    const income = Number(totals.rows[0]?.income || 0);
    const expenses = Number(totals.rows[0]?.expenses || 0);
    return NextResponse.json({ entries: entries.rows, totals: { income, expenses, net: income - expenses }, monthly: monthly.rows });
  } catch (error) {
    console.error("Admin finance GET failed", error);
    return NextResponse.json({ error: "Не удалось загрузить финансовые данные" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request); if (denied) return denied;
  try {
    const body = await request.json();
    const type = body.type === "expense" ? "expense" : body.type === "income" ? "income" : "";
    const amount = Math.round(Number(body.amount));
    const description = String(body.description ?? "").trim().slice(0, 240);
    if (!type) return NextResponse.json({ error: "Выберите приход или расход" }, { status: 400 });
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 1000000000000) return NextResponse.json({ error: "Укажите корректную сумму" }, { status: 400 });
    if (!description) return NextResponse.json({ error: "Добавьте описание операции" }, { status: 400 });
    const result = await pool.query(
      "INSERT INTO admin_finance_entries(entry_type,amount_uzs,description) VALUES($1,$2,$3) RETURNING id,entry_type,amount_uzs,description,created_at",
      [type, amount, description]
    );
    return NextResponse.json(result.rows[0], { status: 201 });
  } catch (error) {
    console.error("Admin finance POST failed", error);
    return NextResponse.json({ error: "Не удалось сохранить финансовую операцию" }, { status: 500 });
  }
}
