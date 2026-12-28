import { env } from "cloudflare:workers";
import { pool } from "@/lib/db";
import { getProductImagesBucket } from "@/lib/product-images";

export const MODEL = "@cf/google/embeddinggemma-2";
export const DIMS = 768;
export const MAX_BYTES = 6 * 1024 * 1024;
export const MAX_RESULTS = 8;

type Ai = { run(model: string, input: unknown): Promise<{ data?: { embedding?: number[] }[] }> };
type R2Bucket = { get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null> };
type ProductImage = { productId: string; imageKey: string };

export class SearchError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function ai(): Ai {
  const binding = (env as unknown as { AI?: Ai }).AI;
  if (!binding) throw new Error("Cloudflare AI binding is not configured");
  return binding;
}
function bucket(): R2Bucket { return getProductImagesBucket() as unknown as R2Bucket; }

export function extractImageKey(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const match = url.match(/^\/api\/images\/([0-9a-f-]{36}\.(?:jpg|jpeg|png|webp|avif))$/i);
  return match?.[1] ?? null;
}
function sniffMime(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  if (b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x00 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return "image/avif";
  return null;
}
function dataUri(bytes: Uint8Array, mime: string): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(binary)}`;
}
async function readR2Image(key: string): Promise<Uint8Array> {
  const object = await bucket().get(key);
  if (!object) throw new Error(`R2 image not found: ${key}`);
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error(`Image size is invalid: ${key}`);
  return bytes;
}
export async function embedImage(bytes: Uint8Array): Promise<number[]> {
  if (!bytes.length) throw new SearchError(400, "Пустой файл");
  if (bytes.length > MAX_BYTES) throw new SearchError(413, "Фото слишком большое. Максимум 6 МБ.");
  const mime = sniffMime(bytes);
  if (!mime) throw new SearchError(415, "Поддерживаются JPEG, PNG и WebP.");
  const result = await ai().run(MODEL, {
    messages: [[{ role: "user", content: [{ type: "image_url", image_url: { url: dataUri(bytes, mime) } }] }]],
    dimensions: DIMS,
  });
  const vector = result.data?.[0]?.embedding;
  if (!vector || vector.length !== DIMS || vector.some(v => !Number.isFinite(v))) {
    throw new Error("Workers AI вернул некорректный embedding");
  }
  return vector;
}

export async function indexProductImages(productId: string): Promise<{ indexed: number; skipped: number }> {
  const result = await pool.query(
    "SELECT id,image_url,gallery,is_active,is_published FROM products WHERE id=$1",
    [productId],
  );
  const product = result.rows[0];
  if (!product || !product.is_active || !product.is_published) {
    await pool.query("DELETE FROM product_image_embeddings WHERE product_id=$1", [productId]);
    return { indexed: 0, skipped: 0 };
  }
  const gallery = Array.isArray(product.gallery) ? product.gallery : [];
  const urls = [...new Set([product.image_url, ...gallery].filter(Boolean))];
  const keys = [...new Set(urls.map(extractImageKey).filter((x): x is string => Boolean(x)))];
  let indexed = 0, skipped = 0;
  for (const key of keys) {
    try {
      const bytes = await readR2Image(key);
      const vector = await embedImage(bytes);
      await pool.query(
        `INSERT INTO product_image_embeddings(image_key,product_id,model,embedding)
         VALUES($1,$2,$3,$4::vector)
         ON CONFLICT(image_key) DO UPDATE SET product_id=EXCLUDED.product_id,model=EXCLUDED.model,embedding=EXCLUDED.embedding,created_at=now()`,
        [key, productId, MODEL, JSON.stringify(vector)],
      );
      indexed++;
    } catch (error) {
      skipped++;
      console.error("visual search: failed to index product image", { productId, key, error });
    }
  }
  await pool.query(
    "DELETE FROM product_image_embeddings WHERE product_id=$1 AND NOT (image_key = ANY($2::text[]))",
    [productId, keys],
  );
  return { indexed, skipped };
}

export async function indexMissingProducts(limit = 5): Promise<{ processed: number; indexed: number; skipped: number; remaining: number }> {
  const products = await pool.query(
    `SELECT p.id FROM products p
     WHERE p.is_active=true AND p.is_published=true
       AND (p.image_url LIKE '/api/images/%' OR EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(COALESCE(p.gallery,'[]'::jsonb)) AS g(url)
         WHERE g.url LIKE '/api/images/%'
       ))
       AND NOT EXISTS (
         SELECT 1 FROM product_image_embeddings e
         WHERE e.product_id=p.id::text AND e.model=$1
       )
     ORDER BY p.created_at DESC LIMIT $2`,
    [MODEL, Math.max(1, Math.min(20, limit))],
  );
  let indexed = 0, skipped = 0;
  for (const row of products.rows) {
    const outcome = await indexProductImages(String(row.id));
    indexed += outcome.indexed;
    skipped += outcome.skipped;
  }
  const remaining = await pool.query(
    `SELECT count(*)::int AS count FROM products p
     WHERE p.is_active=true AND p.is_published=true
       AND (p.image_url LIKE '/api/images/%' OR EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(COALESCE(p.gallery,'[]'::jsonb)) g(url) WHERE g.url LIKE '/api/images/%'
       ))
       AND NOT EXISTS (SELECT 1 FROM product_image_embeddings e WHERE e.product_id=p.id AND e.model=$1)`,
    [MODEL],
  );
  return { processed: products.rows.length, indexed, skipped, remaining: Number(remaining.rows[0]?.count || 0) };
}

export async function findSimilar(photo: Uint8Array) {
  const vector = await embedImage(photo);
  const keys = await pool.query(
    `WITH nearest_images AS (
       SELECT product_id, 1 - (embedding <=> $1::vector) AS score
       FROM product_image_embeddings
       WHERE model=$2
       ORDER BY embedding <=> $1::vector
       LIMIT 120
     )
     SELECT n.product_id, MAX(n.score) AS score
     FROM nearest_images n
     JOIN products p ON p.id::text=n.product_id
     WHERE p.is_active=true AND p.is_published=true
     GROUP BY n.product_id
     ORDER BY score DESC
     LIMIT $3`,
    [JSON.stringify(vector), MODEL, MAX_RESULTS],
  );
  return keys.rows.map((row: Record<string, unknown>) => ({
    id: String(row.product_id), similarity: Math.round(Number(row.score) * 100),
  }));
}
