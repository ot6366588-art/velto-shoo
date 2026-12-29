import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCustomerId } from "@/lib/customer-auth";
import { getProductImagesBucket } from "@/lib/product-images";

export const runtime = "nodejs";
export const maxDuration = 30;

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: NextRequest) {
  if (!getCustomerId(request)) {
    return NextResponse.json({ error: "Войдите в аккаунт, чтобы загрузить фото" }, { status: 401 });
  }
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Выберите фотографию товара" }, { status: 400 });
    const extension = extensions[file.type];
    if (!extension) return NextResponse.json({ error: "Поддерживаются JPG, PNG и WEBP" }, { status: 415 });
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Фотография должна быть не больше 5 МБ" }, { status: 413 });
    }
    const key = randomUUID() + "." + extension;
    await getProductImagesBucket().put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type },
      customMetadata: { originalName: file.name.slice(0, 180) },
    });
    return NextResponse.json({ ok: true, imageUrl: "/api/images/" + key });
  } catch (error) {
    console.error("Customer review photo upload failed", error);
    return NextResponse.json({ error: "Не удалось загрузить фотографию" }, { status: 500 });
  }
}
