import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VELTO.SHOP — Curated streetwear",
  description: "Одежда из Китая под заказ и в наличии. Твой стиль — без компромиссов.",
  applicationName: "VELTO.SHOP",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "VELTO" }
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, maximumScale: 1, themeColor: "#11110f"
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body>{children}</body></html>;
}