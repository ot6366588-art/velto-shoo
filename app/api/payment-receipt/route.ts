import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getProductImagesBucket } from "@/lib/product-images";

export const runtime = "nodejs";
export const maxDuration = 30;

const mimeToExtension: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_SIZE = 5 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Выбери фотографию чека" }, { status: 400 });
    }
    const extension = mimeToExtension[file.type];
    if (!extension) {
      return NextResponse.json({ error: "Поддерживаются JPG, PNG и WEBP" }, { status: 415 });
    }
    if (!file.size || file.size > MAX_SIZE) {
      return NextResponse.json({ error: "Размер чека не должен превышать 5 МБ" }, { status: 413 });
    }

    const key = randomUUID() + "." + extension;
    await getProductImagesBucket().put(key, await file.arrayBuffer(), {
      httpMetadata: { contentType: file.type },
      customMetadata: { originalName: ("payment-receipt-" + file.name).slice(0, 180) },
    });

    return NextResponse.json({ ok: true, url: "/api/images/" + key }, { status: 201 });
  } catch (error) {
    console.error("Payment receipt upload failed", error);
    return NextResponse.json({ error: "Не удалось загрузить чек. Попробуй ещё раз." }, { status: 500 });
  }
}
