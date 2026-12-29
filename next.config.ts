import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/storefront-orders-v5.html", headers: [
      { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
      { key: "Pragma", value: "no-cache" },
      { key: "Expires", value: "0" }
    ] }];
  },
  async headers() {
    return [{ source: "/storefront-orders-v4.html", headers: [
      { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
      { key: "Pragma", value: "no-cache" },
      { key: "Expires", value: "0" }
    ] }, { source: "/api/account/orders/details", headers: [
      { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" }
    ] }];
  },
  async headers() {
    return [
      { source: "/storefront-orders-v3.html", headers: [
        { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" },
        { key: "Pragma", value: "no-cache" },
        { key: "Expires", value: "0" }
      ]},
      { source: "/api/account/orders", headers: [
        { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, max-age=0" }
      ]}
    ];
  },
  images: { remotePatterns: [{ protocol: "https", hostname: "images.unsplash.com" }] }
};
export default nextConfig;