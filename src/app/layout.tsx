import type { Metadata } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "@/components/arc/foundation.css";
import "./globals.css";
import { DemoBadge } from "@/shared/ui/DemoBadge";
import { Providers } from "./providers";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Learning Diagnostics Engine",
  description: "Demo: sinyal belajar untuk mentor. Data demo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-accent="violet" className={`${jakarta.variable} ${geistMono.variable}`}>
      <body>
        <Providers>{children}</Providers>
        <DemoBadge />
      </body>
    </html>
  );
}
