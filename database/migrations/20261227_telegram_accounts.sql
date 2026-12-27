CREATE TABLE IF NOT EXISTS telegram_link_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  telegram_user_id text,
  telegram_chat_id text,
  customer_id uuid REFERENCES customers(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS telegram_link_tokens_chat_idx ON telegram_link_tokens(telegram_chat_id, expires_at DESC);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS telegram_username text;
