import type { NextConfig } from "next";

const noCache = [
  { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
  { key: "Pragma", value: "no-cache" },
  { key: "Expires", value: "0" }
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      ...["/storefront-orders-v3.html", "/storefront-orders-v4.html", "/storefront-orders-v5.html", "/storefront-orders-v6.html"].map((source) => ({
        source,
        headers: noCache
      })),
      {
        source: "/api/account/orders",
        headers: noCache
      },
      {
        source: "/api/account/orders/details",
        headers: noCache
      }
    ];
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }] }
};

export default nextConfig;
