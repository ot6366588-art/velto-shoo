import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  let database: "connected" | "unavailable" = "unavailable";
  try {
    await pool.query("SELECT 1");
    database = "connected";
  } catch (error) {
    console.error("Database health check failed", error);
  }

  const adminConfig = {
    password: Boolean(process.env.ADMIN_PASSWORD),
    sessionSecret: Boolean(process.env.ADMIN_SESSION_SECRET || process.env.AUTH_SECRET),
  };

  return NextResponse.json({
    ok: database === "connected",
    service: "VELTO.SHOP",
    database,
    adminConfig,
    timestamp: new Date().toISOString(),
  }, { status: database === "unavailable" ? 503 : 200 });
}
