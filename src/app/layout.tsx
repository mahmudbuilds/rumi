import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import { Navbar } from "@/components/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "rumi. — Shared Light, Wi-Fi & Hostel Pots for OAU",
  description:
    "Pool roommate shares with Novac Payment and automatically buy IBEDC electricity tokens, shared router data, or pay verified campus bills the moment your pot hits 100%.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F7F6F3] text-[#2F3437]">
        <ConvexClientProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="mt-24 border-t border-[#EAEAEA] bg-[#FFFFFF]">
            <div className="mx-auto flex max-w-5xl flex-col gap-2 px-5 py-8 text-xs text-[#787774] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="font-serif text-lg text-[#111111]">rumi.</span>
                <span>Built for GDG on Campus OAU Builders Jam 2026</span>
              </div>
              <div className="font-mono text-[11px]">
                Powered by Novac Payment API + Convex Real-Time Sync
              </div>
            </div>
          </footer>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
