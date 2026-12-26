# VELTO.SHOP

Responsive streetwear storefront and dark administration workspace.

## Routes
- `/` — public storefront
- `/login` — administrator sign-in
- `/admin` — protected administration dashboard

## Stack
- Next.js 15 App Router
- React 19 and TypeScript
- Neon PostgreSQL
- Lucide icons

## Local development
```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the environment variables in `.env.local` before enabling database and admin features.

## Database
The initial schema is in `database/schema.sql`. It has been applied to the Neon development branch only.

## API
- `GET /api/health` — application/database health
- `GET /api/products` — active public catalog
- `POST /api/orders` — creates orders transactionally and decrements stock
- `GET/POST /api/admin/products` — protected product listing and creation

## Environment
- `DATABASE_URL` — Neon development branch connection string
- `ADMIN_EMAIL` — administrator email
- `ADMIN_PASSWORD` — strong administrator password stored as a deployment secret
- `AUTH_SECRET` — random secret with at least 32 characters

## Implementation status
The storefront and dashboard currently include sample presentation data. Database schema, admin sign-in foundation, protected admin routes, public catalog API and order API are present. Admin product management UI, storefront checkout integration, payment provider, image storage, runtime build verification and hosting deployment remain to be completed.


Build checks: GitHub Actions runs TypeScript, production dependency audit, and Next.js build verification on pushes to `main`.
