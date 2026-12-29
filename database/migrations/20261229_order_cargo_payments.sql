ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS cargo_weight_grams integer NOT NULL DEFAULT 0 CHECK (cargo_weight_grams >= 0),
  ADD COLUMN IF NOT EXISTS cargo_billable_weight_grams integer NOT NULL DEFAULT 0 CHECK (cargo_billable_weight_grams >= 0),
  ADD COLUMN IF NOT EXISTS cargo_fee_uzs integer NOT NULL DEFAULT 0 CHECK (cargo_fee_uzs >= 0),
  ADD COLUMN IF NOT EXISTS cargo_payment_status text NOT NULL DEFAULT 'not_calculated' CHECK (cargo_payment_status IN ('not_calculated','pending','pending_review','paid','rejected')),
  ADD COLUMN IF NOT EXISTS cargo_payment_receipt_url text;

CREATE INDEX IF NOT EXISTS orders_cargo_payment_status_created_idx
  ON orders(cargo_payment_status, created_at DESC);