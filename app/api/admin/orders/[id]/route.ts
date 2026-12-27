import { NextRequest,NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
const statuses=["new","processing","shipped","delivered","cancelled"];
export const runtime="nodejs";
export async function PATCH(request:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const denied=requireAdmin(request);if(denied)return denied;
 try {
  const {id}=await params;const {status}=await request.json();
  if(!statuses.includes(status))return NextResponse.json({error:"Invalid status"},{status:400});
  const r=await pool.query("UPDATE orders SET status=$1,updated_at=NOW() WHERE id=$2 RETURNING id,order_number,status,customer_id",[status,id]);
  if(!r.rowCount)return NextResponse.json({error:"Order not found"},{status:404});
  return NextResponse.json(r.rows[0]);
 }catch(e){console.error(e);return NextResponse.json({error:"Could not update order"},{status:500});}
}