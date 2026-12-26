import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
export async function requireAdmin(){
 const jar=await cookies();
 const token=jar.get(SESSION_COOKIE)?.value;
 if(!token)return null;
 return verifySession(token);
}
