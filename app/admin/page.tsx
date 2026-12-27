import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isAdminSession } from "@/lib/admin-auth";
import AdminPanel from "./AdminPanel";

export const dynamic = "force-dynamic";
export default async function AdminPage() {
  const token = (await cookies()).get("velto_admin")?.value;
  if (!isAdminSession(token)) redirect("/admin/login");
  return <AdminPanel />;
}