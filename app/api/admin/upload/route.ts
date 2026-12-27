import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { requireAdmin } from "@/lib/require-admin";

export const runtime = "nodejs";

function cloudinarySignature(params: Record<string, string>, apiSecret: string) {
  const payload = Object.keys(params).sort().map((key) => key + "=" + params[key]).join("&") + apiSecret;
  return createHash("sha1").update(payload).digest("hex");
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  try {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json({ error: "Загрузка изображений не настроена: добавьте CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY и CLOUDINARY_API_SECRET в Netlify." }, { status: 503 });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Выбери изображение" }, { status: 400 });
    }
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
      return NextResponse.json({ error: "Поддерживаются JPG, PNG, WEBP и AVIF" }, { status: 415 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "Максимальный размер файла — 8 МБ" }, { status: 413 });
    }

    const timestamp = String(Math.floor(Date.now() / 1000));
    const params = { folder: "velto-shop/products", timestamp };
    const signature = cloudinarySignature(params, apiSecret);
    const uploadForm = new FormData();
    uploadForm.append("file", file, file.name);
    uploadForm.append("api_key", apiKey);
    uploadForm.append("timestamp", timestamp);
    uploadForm.append("folder", params.folder);
    uploadForm.append("signature", signature);

    const response = await fetch("https://api.cloudinary.com/v1_1/" + encodeURIComponent(cloudName) + "/image/upload", {
      method: "POST",
      body: uploadForm,
      cache: "no-store"
    });
    const result = await response.json() as { secure_url?: string; error?: { message?: string } };

    if (!response.ok || !result.secure_url) {
      console.error("Cloudinary upload failed", response.status, result.error?.message || "Unknown upload error");
      return NextResponse.json({ error: "Cloudinary не принял изображение. Проверьте настройки хранилища." }, { status: 502 });
    }

    return NextResponse.json({ url: result.secure_url });
  } catch (error) {
    console.error("Image upload failed", error);
    return NextResponse.json({ error: "Не удалось загрузить изображение" }, { status: 500 });
  }
}
