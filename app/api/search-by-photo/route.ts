import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { pool } from "@/lib/db";

export const runtime = "nodejs";

type AIResult = { data?: Array<{ embedding?: number[] }> };
type WorkersAI = { run: (model: string, input: Record<string, unknown>) => Promise<AIResult> };
type ProductRow = {
  id: string;
  name: string;
  description: string | null;
  price_uzs: number | string;
  product_mode: string;
  image_url: string | null;
  gallery: unknown;
  category: string | null;
  material: string | null;
  fit_notes: string | null;
};

function toBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function imageDataUri(url: string, requestUrl: string): Promise<string | null> {
  try {
    const parsed = new URL(url, requestUrl);
    if (parsed.protocol !== "https:" && parsed.origin !== new URL(requestUrl).origin) return null;
    const response = await fetch(parsed, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) return null;
    const declaredLength = Number(response.headers.get("content-length") || 0);
    if (declaredLength > 2 * 1024 * 1024) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.length || bytes.length > 2 * 1024 * 1024) return null;
    return `data:${contentType};base64,${toBase64(bytes)}`;
  } catch {
    return null;
  }
}

function cosine(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return -1;
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return aa && bb ? dot / (Math.sqrt(aa) * Math.sqrt(bb)) : -1;
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Загрузите фотографию товара." }, { status: 400 });
    }
    if (!file.type.startsWith("image/") || file.size < 1 || file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "Поддерживаются изображения размером до 8 МБ." }, { status: 400 });
    }

    const result = await pool.query<ProductRow>(
      `SELECT p.id,p.name,p.description,p.price_uzs,p.product_mode,p.image_url,p.gallery,
              p.material,p.fit_notes,c.name AS category
       FROM products p
       LEFT JOIN categories c ON c.id=p.category_id
       WHERE p.is_active=true AND p.is_published=true
       ORDER BY p.is_featured DESC,p.created_at DESC
       LIMIT 30`
    );
    if (!result.rows.length) {
      return NextResponse.json({ products: [] });
    }

    const queryImage = `data:${file.type};base64,${toBase64(new Uint8Array(await file.arrayBuffer()))}`;
    const productImages = await Promise.all(result.rows.map(async (product) => {
      const gallery = Array.isArray(product.gallery) ? product.gallery : [];
      const imageUrl = (typeof gallery[0] === "string" && gallery[0]) || product.image_url || "";
      return imageUrl ? imageDataUri(imageUrl, request.url) : null;
    }));

    const conversations: Array<Array<{ role: "user"; content: string | Array<Record<string, unknown>> }>> = [
      [{ role: "user", content: [
        { type: "text", text: "task: search result | query: find visually similar clothing, footwear or fashion accessories in an online shop catalog" },
        { type: "image_url", image_url: { url: queryImage } },
      ] }],
    ];
    result.rows.forEach((product, index) => {
      const description = [
        product.name,
        product.category,
        product.description,
        product.material,
        product.fit_notes,
      ].filter(Boolean).join(" | ");
      const image = productImages[index];
      conversations.push([{ role: "user", content: image ? [
        { type: "text", text: `task: search result | document: ${description}` },
        { type: "image_url", image_url: { url: image } },
      ] : `task: search result | document: ${description}` }]);
    });

    const ai = (env as unknown as { AI: WorkersAI }).AI;
    const embeddings = await ai.run("@cf/google/embeddinggemma-2", { messages: conversations });
    const vectors = embeddings.data || [];
    const queryVector = vectors[0]?.embedding;
    if (!queryVector?.length) {
      throw new Error("Модель поиска не вернула вектор фотографии.");
    }

    const ranked = result.rows.map((product, index) => ({
      id: product.id,
      score: cosine(queryVector, vectors[index + 1]?.embedding || []),
    })).filter(item => item.score >= 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    return NextResponse.json({
      products: ranked.map(item => ({ id: item.id, similarity: Math.round(item.score * 100) })),
    });
  } catch (error) {
    console.error("Photo product search failed", error);
    return NextResponse.json({
      error: "Не удалось найти похожие товары. Попробуйте другое фото чуть позже.",
    }, { status: 500 });
  }
}
