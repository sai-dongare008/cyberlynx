import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://learnkot.com";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin", "/hacker-admin221", "/stapmember"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
