# VELTO.SHOP

Premium streetwear storefront for China pre-orders and in-stock products.

## Stack
- Next.js 16 / React 19 / TypeScript
- Motion (Framer Motion) for transitions
- PostgreSQL integration planned for the next backend phase
- Telegram Bot API notifications planned for order lifecycle events

## Local development
```bash
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and configure production secrets in Vercel.

## Product modes
- `IN_STOCK`: ready to ship
- `PREORDER`: ordered from China after customer purchase

Never put bot tokens or database credentials in client-side code.