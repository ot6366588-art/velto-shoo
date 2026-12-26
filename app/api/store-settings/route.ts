import {NextResponse} from "next/server";
import {databaseConfigured,sql} from "@/lib/db";
export const runtime="nodejs";
const keys=["delivery_courier_fee","delivery_pickup_fee","delivery_auto_fee","delivery_air_fee","free_delivery_from"];
export async function GET(){
 if(!databaseConfigured()||!sql)return NextResponse.json({settings:{delivery_courier_fee:0,delivery_pickup_fee:0,delivery_auto_fee:0,delivery_air_fee:0,free_delivery_from:0}});
 try{const rows=await sql`SELECT key,value FROM store_settings WHERE key=ANY(${keys})`;return NextResponse.json({settings:Object.fromEntries(rows.map(r=>[r.key,Number(r.value)]))});}
 catch{return NextResponse.json({error:"Unable to load delivery options"},{status:500});}
}