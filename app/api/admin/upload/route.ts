import {NextRequest,NextResponse} from "next/server";
import {put} from "@vercel/blob";
import {requireAdmin} from "@/lib/require-admin";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const denied=requireAdmin(request);if(denied)return denied;
 try{
  const form=await request.formData();const file=form.get("file");
  if(!(file instanceof File))return NextResponse.json({error:"Выбери изображение"},{status:400});
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type))return NextResponse.json({error:"Поддерживаются JPG, PNG, WEBP и AVIF"},{status:415});
  if(file.size>8*1024*1024)return NextResponse.json({error:"Максимальный размер файла — 8 МБ"},{status:413});
  const blob=await put("products/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"-"),file,{access:"public",addRandomSuffix:true});
  return NextResponse.json({url:blob.url});
 }catch(e){console.error("Image upload failed",e);return NextResponse.json({error:"Не удалось загрузить изображение"},{status:500})}
}