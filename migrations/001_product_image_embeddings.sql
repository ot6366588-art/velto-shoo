-- VELTO.SHOP visual product search: apply once in Neon SQL Editor.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS product_image_embeddings (
  image_key text PRIMARY KEY,
  product_id text NOT NULL,
  model text NOT NULL,
  embedding vector(768) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_image_embeddings_product_model_idx
  ON product_image_embeddings (product_id, model);

CREATE INDEX IF NOT EXISTS product_image_embeddings_model_idx
  ON product_image_embeddings (model);
