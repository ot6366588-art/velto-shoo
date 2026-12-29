-- VELTO.SHOP PostgreSQL schema (PostgreSQL 18)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL UNIQUE,
 slug text NOT NULL UNIQUE,
 sort_order integer NOT NULL DEFAULT 0,
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL,
 phone text NOT NULL UNIQUE,
 email text,
 telegram_chat_id text,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL,
 slug text NOT NULL UNIQUE,
 description text NOT NULL DEFAULT '',
 category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
 price_uzs integer NOT NULL CHECK(price_uzs>=0),
 compare_at_price_uzs integer CHECK(compare_at_price_uzs IS NULL OR compare_at_price_uzs>=0),
 sku text UNIQUE,
 image_url text,
 gallery jsonb NOT NULL DEFAULT '[]'::jsonb,
 product_mode text NOT NULL DEFAULT 'PREORDER' CHECK(product_mode IN ('PREORDER','IN_STOCK')),
 stock_quantity integer NOT NULL DEFAULT 0 CHECK(stock_quantity>=0),
 weight_grams integer NOT NULL DEFAULT 0 CHECK(weight_grams>=0),
 sizes jsonb NOT NULL DEFAULT '[]'::jsonb,
 colors jsonb NOT NULL DEFAULT '[]'::jsonb,
 color_images jsonb NOT NULL DEFAULT '{}'::jsonb,
 material text NOT NULL DEFAULT '',
 fit_notes text NOT NULL DEFAULT '',
 is_active boolean NOT NULL DEFAULT true,
 is_published boolean NOT NULL DEFAULT false,
 is_featured boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_number bigint NOT NULL UNIQUE,
 customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
 customer_name text NOT NULL,
 phone text NOT NULL,
 address text NOT NULL DEFAULT '',
 delivery_method text NOT NULL DEFAULT 'courier',
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','processing','shipped','delivered','cancelled')),
 subtotal_uzs integer NOT NULL DEFAULT 0 CHECK(subtotal_uzs>=0),
 delivery_fee_uzs integer NOT NULL DEFAULT 0 CHECK(delivery_fee_uzs>=0),
 total_uzs integer NOT NULL DEFAULT 0 CHECK(total_uzs>=0),
 notes text NOT NULL DEFAULT '',
 payment_method text NOT NULL DEFAULT 'cash_on_delivery',
 payment_status text NOT NULL DEFAULT 'pending',
 payment_receipt_url text,
 cargo_weight_grams integer NOT NULL DEFAULT 0 CHECK(cargo_weight_grams>=0),
 cargo_billable_weight_grams integer NOT NULL DEFAULT 0 CHECK(cargo_billable_weight_grams>=0),
 cargo_fee_uzs integer NOT NULL DEFAULT 0 CHECK(cargo_fee_uzs>=0),
 cargo_payment_status text NOT NULL DEFAULT 'not_calculated' CHECK(cargo_payment_status IN ('not_calculated','pending','pending_review','paid','rejected')),
 cargo_payment_receipt_url text,
 promo_code text,
 discount_uzs integer NOT NULL DEFAULT 0 CHECK(discount_uzs>=0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 product_id uuid REFERENCES products(id) ON DELETE SET NULL,
 product_name text NOT NULL,
 unit_price_uzs integer NOT NULL CHECK(unit_price_uzs>=0),
 quantity integer NOT NULL CHECK(quantity>0),
 line_total_uzs integer NOT NULL CHECK(line_total_uzs>=0),
 size_label text NOT NULL DEFAULT '',
 color_label text NOT NULL DEFAULT '',
 product_mode text NOT NULL DEFAULT 'PREORDER'
);

CREATE TABLE IF NOT EXISTS promo_codes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE,
 discount_percent integer NOT NULL CHECK(discount_percent BETWEEN 1 AND 90),
 is_active boolean NOT NULL DEFAULT true,
 starts_at timestamptz,
 ends_at timestamptz,
 usage_limit integer CHECK(usage_limit IS NULL OR usage_limit>0),
 usage_count integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS store_settings (
 key text PRIMARY KEY,
 value jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL,
 email text NOT NULL UNIQUE,
 password_hash text NOT NULL,
 role text NOT NULL DEFAULT 'admin' CHECK(role IN ('owner','admin','manager')),
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);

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

CREATE INDEX IF NOT EXISTS products_active_created_idx ON products(is_active,created_at DESC);
CREATE INDEX IF NOT EXISTS products_published_idx ON products(is_published,is_active,created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_created_idx ON orders(status,created_at DESC);
CREATE INDEX IF NOT EXISTS orders_payment_status_created_idx ON orders(payment_status,created_at DESC);
CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON order_items(order_id);
CREATE INDEX IF NOT EXISTS product_reviews_product_created_idx ON product_reviews(product_id,created_at DESC);
