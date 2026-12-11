import type { MetadataRoute } from "next";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://cyberlynx.com";

  const courses = COURSES_CATALOG.map((c) => ({
    url: `${siteUrl}/courses/${c.slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.85,
  }));

  return [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/live`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    ...courses,
  ];
}
