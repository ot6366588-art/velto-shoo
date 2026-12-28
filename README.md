# VELTO.SHOP

Production storefront is hosted and deployed on Cloudflare Workers.

## Active production source

- Worker: velto-shop
- Source branch: cloudflare-migration
- Deployment: GitHub Actions workflow Deploy VELTO.SHOP to Cloudflare Workers
- Database: Neon PostgreSQL through Cloudflare Hyperdrive
- Product images: Cloudflare R2
- Customer and owner notifications: Telegram Bot API

The cloudflare-migration branch is the active production source. Use that branch for storefront, API, database migration, and Cloudflare deployment changes.

## Local development

Install dependencies with npm install, copy .env.example to .env.local, and run npm run dev.

Production secrets and bindings are configured in Cloudflare Dashboard → Workers & Pages → velto-shop → Settings → Variables and Secrets.

## Database

- Neon project: velto-shop
- PostgreSQL 18
- Canonical schema: database/schema.sql
- Catalog and reviews migration: database/migrations/001_catalog_and_verified_reviews.sql
- Telegram customer-linking migration: database/migrations/20261227_telegram_accounts.sql

Do not replace production data with development data. Apply reviewed, additive migrations only.
