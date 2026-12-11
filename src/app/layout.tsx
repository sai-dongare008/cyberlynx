import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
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

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://cyberlynx.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CyberLynx | Live & Recorded Cybersecurity Training Platform",
    template: "%s | CyberLynx",
  },
  description:
    "Stop reading about hacks. Start stopping them. Live instructor-led Zoom & Google Meet attack labs, recorded training tracks, and QR-verified cybersecurity certifications.",
  keywords: [
    "CyberLynx",
    "Cybersecurity Training",
    "Ethical Hacking Course",
    "Web App Pentesting",
    "OSCP Prep",
    "Bug Bounty",
  ],
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "CyberLynx",
    title: "CyberLynx — Unlock Your Cyber Defence",
    description:
      "Live & recorded cybersecurity training with real-time attack labs and verified certifications.",
  },
  twitter: {
    card: "summary_large_image",
    title: "CyberLynx — Unlock Your Cyber Defence",
    description:
      "Stop reading about hacks. Start stopping them. Live cohorts & recorded cybersecurity labs.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#05040A",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#05040A] text-white antialiased selection:bg-[#7B5CFA]/40 selection:text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-[#7B5CFA] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
