import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getProductImagesBucket } from "@/lib/product-images";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";
export const maxDuration = 60;

const mimeToExtension: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif",
};
const MAX_FILES = 8;
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_TOTAL_SIZE = 60 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const form = await request.formData();
    const files = form.getAll("files").filter((item): item is File => item instanceof File);
    const legacy = form.get("file");
    if (!files.length && legacy instanceof File) files.push(legacy);
    if (!files.length) return NextResponse.json({ error: "Выбери хотя бы одну фотографию" }, { status: 400 });
    if (files.length > MAX_FILES) return NextResponse.json({ error: "Можно загрузить не более 8 фотографий за раз" }, { status: 400 });
    const total = files.reduce((sum, file) => sum + file.size, 0);
    if (total > MAX_TOTAL_SIZE) return NextResponse.json({ error: "Общий размер фотографий не должен превышать 60 МБ" }, { status: 413 });

    const bucket = getProductImagesBucket();
    const uploaded: { url: string; key: string; name: string; size: number }[] = [];
    for (const file of files) {
      const extension = mimeToExtension[file.type];
      if (!extension) return NextResponse.json({ error: "Поддерживаются JPG, PNG, WEBP и AVIF" }, { status: 415 });
      if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Каждая фотография должна быть не больше 15 МБ" }, { status: 413 });
    }
    for (const file of files) {
      const extension = mimeToExtension[file.type];
      const key = randomUUID() + "." + extension;
      await bucket.put(key, await file.arrayBuffer(), {
        httpMetadata: { contentType: file.type },
        customMetadata: { originalName: file.name.slice(0, 180) },
      });
      uploaded.push({ url: "/api/images/" + key, key, name: file.name, size: file.size });
    }
    return NextResponse.json({ files: uploaded, url: uploaded[0].url });
  } catch (error) {
    console.error("Cloudflare R2 image upload failed", error);
    return NextResponse.json({ error: "Не удалось сохранить фотографии в Cloudflare R2" }, { status: 500 });
  }
}
