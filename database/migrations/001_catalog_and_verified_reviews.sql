-- Additions applied to the VELTO.SHOP development branch.
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_mode text NOT NULL DEFAULT 'PREORDER';
ALTER TABLE products ADD COLUMN IF NOT EXISTS weight_grams integer NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS colors jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS gallery jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS material text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS fit_notes text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT false;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS telegram_chat_id text;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS size_label text NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS color_label text NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS product_mode text NOT NULL DEFAULT 'PREORDER';
CREATE TABLE IF NOT EXISTS product_reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 customer_phone text NOT NULL,
 rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
 review_text text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,product_id)
);
CREATE INDEX IF NOT EXISTS product_reviews_product_created_idx ON product_reviews(product_id,created_at DESC);
CREATE INDEX IF NOT EXISTS products_published_idx ON products(is_published,is_active,created_at DESC);
