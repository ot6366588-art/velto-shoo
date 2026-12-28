import { NextResponse } from "next/server";
import { getProductImagesBucket } from "@/lib/product-images";

export const runtime = "nodejs";

const contentTypes: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> }
) {
  try {
    const { key } = await context.params;
    if (!/^[0-9a-f-]{36}\.(jpg|png|webp|avif)$/i.test(key)) {
      return NextResponse.json({ error: "Изображение не найдено" }, { status: 404 });
    }

    const extension = key.split(".").pop() || "";
    const image = await getProductImagesBucket().get(key);
    if (!image) {
      return NextResponse.json({ error: "Изображение не найдено" }, { status: 404 });
    }

    const headers = new Headers();
    image.writeHttpMetadata?.(headers);
    headers.set("Content-Type", image.httpMetadata?.contentType || contentTypes[extension] || "application/octet-stream");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    headers.set("X-Content-Type-Options", "nosniff");

    const bytes = await image.arrayBuffer();
    headers.set("Content-Length", String(bytes.byteLength));
    return new Response(bytes, { status: 200, headers });
  } catch (error) {
    console.error("Cloudflare R2 image read failed", error);
    return NextResponse.json({ error: "Не удалось получить изображение" }, { status: 500 });
  }
}
