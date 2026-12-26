import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VELTO.SHOP — Wear Your Identity",
  description: "Streetwear, essentials and statement pieces. VELTO.SHOP.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}