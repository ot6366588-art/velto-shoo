import { NextResponse } from "next/server";
export async function GET() {
  return NextResponse.json({ ok: true, service: "VELTO.SHOP", timestamp: new Date().toISOString() });
}