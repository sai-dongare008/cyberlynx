import type { Metadata, Viewport } from "next";
import { Jost, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const jost = Jost({
  subsets: ["latin"],
  variable: "--font-jost",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL || "https://saidongare.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SAI DONGARE | Cybersecurity Portfolio & Interactive Security Lab",
    template: "%s | SAI DONGARE",
  },
  description:
    "Personal cybersecurity portfolio of Sai Dongare. Explore defensive & offensive security projects, 3D skill sphere, Markdown CTF write-ups, and an interactive browser-based Security Lab.",
  keywords: [
    "Sai Dongare",
    "Cybersecurity Portfolio",
    "Network Security",
    "Web Security",
    "SOC Monitoring",
    "Incident Response",
    "CTF Writeups",
    "Security Lab",
  ],
  authors: [{ name: "Sai Dongare" }],
  creator: "Sai Dongare",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "SAI DONGARE",
    title: "SAI DONGARE — Protect Your Data",
    description:
      "3D Cybersecurity Portfolio, Interactive Security Lab, Terminal, and CTF Write-ups.",
  },
  twitter: {
    card: "summary_large_image",
    title: "SAI DONGARE — Protect Your Data",
    description:
      "3D Cybersecurity Portfolio, Interactive Security Lab, Terminal, and CTF Write-ups.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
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
      className={`${jost.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-black text-white antialiased selection:bg-[#FF7A45]/30 selection:text-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-[#FF7A45] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-black"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
