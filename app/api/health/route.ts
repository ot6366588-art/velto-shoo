import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
export const runtime = "nodejs";
export async function GET() {
  let database: "connected" | "not_configured" | "unavailable" = "not_configured";
  if (process.env.DATABASE_URL) {
    try { await pool.query("SELECT 1"); database = "connected"; }
    catch (error) { console.error("Database health check failed", error); database = "unavailable"; }
  }
  const adminConfig = {
    password: Boolean(process.env.ADMIN_PASSWORD),
    sessionSecret: Boolean(process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET),
  };
  return NextResponse.json({
    ok: database !== "unavailable",
    service: "VELTO.SHOP",
    database,
    adminConfig,
    timestamp: new Date().toISOString()
  }, { status: database === "unavailable" ? 503 : 200 });
}
