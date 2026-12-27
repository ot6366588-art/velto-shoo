import { env } from "cloudflare:workers";

type R2ObjectBody = {
  body: ReadableStream<Uint8Array>;
  httpMetadata?: { contentType?: string };
  writeHttpMetadata?: (headers: Headers) => void;
};
type ProductImagesBucket = {
  put: (
    key: string,
    value: ArrayBuffer,
    options: {
      httpMetadata: { contentType: string };
      customMetadata: { originalName: string };
    }
  ) => Promise<unknown>;
  get: (key: string) => Promise<R2ObjectBody | null>;
};
type WorkerBindings = { VELTO_IMAGES: ProductImagesBucket };

export function getProductImagesBucket() {
  return (env as unknown as WorkerBindings).VELTO_IMAGES;
}
