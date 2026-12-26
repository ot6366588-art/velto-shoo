import { requireAdmin } from "@/lib/require-admin";
import {NextRequest,NextResponse} from "next/server";
import {databaseConfigured,sql} from "@/lib/db";
export const runtime="nodejs";
const defaults={store_name:"VELTO.SHOP",support_phone:"",support_telegram:"",currency:"UZS",delivery_courier_fee:0,delivery_pickup_fee:0,delivery_auto_fee:0,delivery_air_fee:0,free_delivery_from:0};
export async function GET(){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{const rows=await sql`SELECT key,value FROM store_settings`;const settings={...defaults,...Object.fromEntries(rows.map(r=>[r.key,r.value]))};return NextResponse.json({settings});}
 catch{return NextResponse.json({error:"Unable to load settings"},{status:500});}
}
export async function PUT(request:NextRequest){
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
 if(!databaseConfigured()||!sql)return NextResponse.json({error:"Database is not configured"},{status:503});
 try{
  const b=await request.json();const allowed=Object.keys(defaults);
  for(const key of allowed){if(b[key]===undefined)continue;if(key==="store_name"||key==="support_phone"||key==="support_telegram"||key==="currency"){if(typeof b[key]!=="string"||b[key].length>180)throw new Error("Invalid setting: "+key);}else if(!Number.isInteger(Number(b[key]))||Number(b[key])<0)throw new Error("Invalid setting: "+key);}
  await sql.begin(async tx=>{for(const key of allowed){if(b[key]===undefined)continue;await tx`INSERT INTO store_settings(key,value,updated_at) VALUES(${key},${JSON.stringify(b[key])}::jsonb,NOW()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()`; }});
  return NextResponse.json({ok:true});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Unable to save settings"},{status:400});}
}