import { NextRequest,NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/require-admin";
export const runtime="nodejs";
export async function GET(request:NextRequest) {
 const denied=requireAdmin(request); if(denied)return denied;
 try {
  const r=await pool.query(`SELECT o.id,o.order_number,o.customer_name,o.phone,o.address,o.delivery_method,o.status,o.subtotal_uzs,o.delivery_fee_uzs,o.discount_uzs,o.promo_code,o.total_uzs,o.notes,o.created_at,o.payment_method,o.payment_status,o.payment_receipt_url,o.cargo_weight_grams,o.cargo_billable_weight_grams,o.cargo_fee_uzs,o.cargo_payment_status,o.cargo_payment_receipt_url,COALESCE(json_agg(json_build_object('name',i.product_name,'size',i.size_label,'color',i.color_label,'quantity',i.quantity,'lineTotal',i.line_total_uzs,'weightGrams',COALESCE(p.weight_grams,0),'productMode',i.product_mode,'image',COALESCE(NULLIF(p.color_images->>i.color_label,''),p.image_url))) FILTER (WHERE i.id IS NOT NULL),'[]') AS items FROM orders o LEFT JOIN order_items i ON i.order_id=o.id LEFT JOIN products p ON p.id=i.product_id GROUP BY o.id ORDER BY o.created_at DESC LIMIT 100`);
  return NextResponse.json(r.rows);
 } catch(e){console.error(e);return NextResponse.json({error:"Could not load orders"},{status:500});}
}