ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS payment_receipt_url text;

CREATE INDEX IF NOT EXISTS orders_payment_status_created_idx
  ON orders(payment_status, created_at DESC);
