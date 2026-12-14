import type { Metadata } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import "@/components/arc/foundation.css";
import "./globals.css";
import { DemoBadge } from "@/shared/ui/DemoBadge";
import { Providers } from "./providers";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Learning Diagnostics Engine",
  description: "Demo: sinyal belajar untuk mentor. Data demo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-accent="blue" className={`${geist.variable} ${inter.variable} ${geistMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
        <DemoBadge />
      </body>
    </html>
  );
}
