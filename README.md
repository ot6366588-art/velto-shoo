# VELTO.SHOP

Premium streetwear storefront for China pre-orders and in-stock products.

## Production platform

- Hosting and deployment: Cloudflare Workers
- Build/runtime: Next.js 16, React 19, TypeScript, Vite and vinext
- Database: Neon PostgreSQL 18, connected to the Worker through Cloudflare Hyperdrive
- Product images: Cloudflare R2 (VELTO_IMAGES)
- Customer and owner notifications: Telegram Bot API

The production Worker is named velto-shop. The Cloudflare deployment workflow runs on pushes to the cloudflare-migration branch and can also be started manually from GitHub Actions.

## Local development

Run npm install, copy .env.example to .env.local, then run npm run dev.

For local database access, set DATABASE_URL. In production, the Worker uses the Cloudflare HYPERDRIVE binding; do not put production database credentials in Git.

## Cloudflare Worker configuration

Configure production secrets in Cloudflare Dashboard → Workers & Pages → velto-shop → Settings → Variables and Secrets:

| Variable / binding | Purpose |
|---|---|
| ADMIN_PASSWORD | Admin sign-in password |
| ADMIN_SESSION_SECRET | Signs the admin session cookie |
| VELTO_CUSTOMER_SESSION_SECRET | Signs customer account sessions (minimum 32 characters) |
| TELEGRAM_BOT_TOKEN | Telegram bot token |
| TELEGRAM_ADMIN_CHAT_ID | Owner chat ID for new-order alerts |
| TELEGRAM_WEBHOOK_SECRET | Verifies Telegram webhook requests |
| HYPERDRIVE | Secure connection from the Worker to Neon PostgreSQL |
| VELTO_IMAGES | Cloudflare R2 bucket for product images |
| ASSETS | Static assets binding |

Keep all secrets in Cloudflare and never commit them to Git.

## Database

- Neon project: velto-shop
- PostgreSQL 18
- Canonical schema: database/schema.sql
- Additive catalog/review migration: database/migrations/001_catalog_and_verified_reviews.sql
- Telegram customer-linking migration: database/migrations/20261227_telegram_accounts.sql

Production data must not be replaced with development or test data. Apply only reviewed, additive migrations.

## Telegram setup

1. Configure the Telegram secrets in the Cloudflare Worker.
2. Sign in to /admin/login.
3. Open Admin → Settings → Connect Telegram.
4. Customers can open the store bot and share their phone number to link order updates.

## Product modes

- IN_STOCK: ready to ship.
- PREORDER: ordered from China after customer purchase.

Product reviews are accepted only when the order is marked delivered and the phone/order/product match a recorded purchase. The current checkout is a purchase request, not a payment gateway; order totals and delivery terms must be confirmed by the store before payment.

## Security

- Admin pages and admin APIs require the signed velto_admin session cookie.
- Product uploads are admin-only and use the Cloudflare R2 bucket.
- Telegram webhook requests require the configured secret header.
