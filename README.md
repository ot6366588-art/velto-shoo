# VELTO.SHOP

Premium streetwear storefront for China pre-orders and in-stock products.

## Stack
- Next.js 16 / React 19 / TypeScript
- Motion (Framer Motion) for storefront transitions
- PostgreSQL 18 on Neon
- Vercel Blob for product photography
- Telegram Bot API for owner and customer notifications

## Local development
```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local`.

## Required Vercel environment variables

Set these in **Vercel → velto-shoo → Settings → Environment Variables**:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection (configured separately for Production and Preview) |
| `BLOB_READ_WRITE_TOKEN` | Product photo uploads |
| `ADMIN_PASSWORD` | Password for `/admin/login` |
| `AUTH_SECRET` | Random secret used to sign the admin session cookie |
| `TELEGRAM_BOT_TOKEN` | Existing VELTO Telegram bot token |
| `TELEGRAM_ADMIN_CHAT_ID` | Owner's Telegram chat ID for new-order alerts |
| `TELEGRAM_WEBHOOK_SECRET` | Secret header used to verify Telegram webhook requests |
| `NEXT_PUBLIC_STORE_URL` | Public store URL, e.g. `https://velto-shoo.vercel.app` |

Use separate strong values for `ADMIN_PASSWORD`, `AUTH_SECRET`, and `TELEGRAM_WEBHOOK_SECRET`. Apply admin and Telegram values to Production and Preview. Never commit secrets to Git.

## Database
- Neon project: `velto-shop`
- PostgreSQL 18
- Production and development branches are kept separate.
- Canonical schema: `database/schema.sql`
- Additive catalog/review migration: `database/migrations/001_catalog_and_verified_reviews.sql`

The initial schema has been applied to both Neon branches. Do not replace production data with development test data.

## Telegram setup
1. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, and `NEXT_PUBLIC_STORE_URL` in Vercel.
2. Sign in to `/admin/login`.
3. Open Admin → Settings → Connect Telegram.
4. Customers can open the store bot and share their phone number to link order updates.

## Product modes
- `IN_STOCK`: ready to ship.
- `PREORDER`: ordered from China after customer purchase.

Product reviews are accepted only when the order is marked delivered and the phone/order/product match a recorded purchase. Order totals and delivery terms must be confirmed by the store before payment; the current checkout is a purchase request, not a payment gateway.

## Security
- Admin pages and admin APIs require the signed `velto_admin` session cookie.
- Product uploads are admin-only and limited to supported image formats up to 8 MB.
- Telegram webhook requests require the configured secret header.
