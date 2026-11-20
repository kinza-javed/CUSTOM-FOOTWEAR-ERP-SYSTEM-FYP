import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Footwear ERP — Wholesale Management System",
  description:
    "Custom Footwear ERP System: Digitizing Wholesale Footwear Management for Real-Time Business Insights. Manage inventory, orders, profit/loss, and sales predictions.",
  keywords: "ERP, footwear, wholesale, inventory, management, Pakistan, Saudi Arabia",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
