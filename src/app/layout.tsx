import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter, JetBrains_Mono, Playfair_Display, Syne } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

const syne = Syne({
  subsets: ["latin"],
  variable: "--font-syne",
  weight: ["600", "700", "800"],
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  weight: ["600", "700"],
  style: ["italic"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://learnkot.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Learnkot | Live Cybersecurity Training Platform",
    template: "%s | Learnkot",
  },
  description:
    "Stop reading about hacks. Start stopping them. Live instructor-led Zoom & Google Meet attack labs, study material, and portal.",
  keywords: [
    "Learnkot",
    "Live Cybersecurity Classes",
    "Live Attack Labs",
    "Zoom Security Training",
    "Cybersecurity Material",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "Learnkot",
    title: "Learnkot — Unlock Your Cyber Defence",
    description:
      "Live & recorded cybersecurity training with real-time attack labs and verified certifications.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Learnkot — Unlock Your Cyber Defence",
    description:
      "Stop reading about hacks. Start stopping them. Live cohorts & recorded cybersecurity labs.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#F8FAFC",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Reading x-nonce forces per-request nonce propagation to Next.js inline scripts
  // and prevents static prerender CDN wildcard CORS headers (CRLX-001, CRLX-002).
  const reqHeaders = await headers();
  const nonce = reqHeaders.get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      data-theme="light"
      data-csp-nonce={nonce ? "active" : undefined}
      className={`${inter.variable} ${jetbrainsMono.variable} ${syne.variable} ${playfair.variable}`}
    >
      <body className="min-h-screen bg-[#F8FAFC] text-slate-900 antialiased transition-colors duration-200 selection:bg-[#6D4AFF]/20 selection:text-slate-900 dark:bg-[#05040A] dark:text-white dark:selection:bg-[#7B5CFA]/40 dark:selection:text-white">
        <ThemeProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-[#6D4AFF] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
          >
            Skip to main content
          </a>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
