import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getProductImagesBucket } from "@/lib/product-images";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";

const mimeToExtension: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Выбери изображение" }, { status: 400 });
    }
    const extension = mimeToExtension[file.type];
    if (!extension) {
      return NextResponse.json({ error: "Поддерживаются JPG, PNG, WEBP и AVIF" }, { status: 415 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "Максимальный размер файла — 8 МБ" }, { status: 413 });
    }

    const key = randomUUID() + "." + extension;
    await getProductImagesBucket().put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type },
      customMetadata: { originalName: file.name.slice(0, 180) },
    });

    return NextResponse.json({ url: "/api/images/" + key });
  } catch (error) {
    console.error("Cloudflare R2 image upload failed", error);
    return NextResponse.json({ error: "Не удалось сохранить изображение в Cloudflare R2" }, { status: 500 });
  }
}
