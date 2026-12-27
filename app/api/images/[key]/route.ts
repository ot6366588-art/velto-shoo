import { getStore } from "@netlify/blobs";
import { NextResponse } from "next/server";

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
    const store = getStore("velto-product-images", { region: "ap-southeast-1" });
    const image = await store.get(key, { type: "arrayBuffer", consistency: "strong" });
    if (!image) {
      return NextResponse.json({ error: "Изображение не найдено" }, { status: 404 });
    }

    return new Response(image, {
      headers: {
        "Content-Type": contentTypes[extension] || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Netlify Blobs image read failed", error);
    return NextResponse.json({ error: "Не удалось получить изображение" }, { status: 500 });
  }
}
