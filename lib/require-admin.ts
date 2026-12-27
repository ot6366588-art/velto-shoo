import { NextRequest, NextResponse } from "next/server";
import { isAdminSession } from "@/lib/admin-auth";
export function requireAdmin(request: NextRequest) {
  if (isAdminSession(request.cookies.get("velto_admin")?.value)) return null;
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}