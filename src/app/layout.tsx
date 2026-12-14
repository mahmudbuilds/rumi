import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "@fontsource/instrument-serif/400.css";
import "./globals.css";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "rumi. — Shared hostel bills, auto-paid via Novac",
  description:
    "Pool IBEDC prepaid electricity, shared MiFi data, and hostel rent with roommates on OAU campus. Powered by Novac Payment API and real-time Convex sync.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className="min-h-screen bg-[#F7F6F3] text-[#111111] antialiased">
        <ConvexClientProvider>
          <Navbar />
          <main>{children}</main>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
