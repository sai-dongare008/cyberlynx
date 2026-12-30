import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  ensureStoreReady,
  hasVerifiedActiveEnrollment,
  LEGACY_SEED_COURSE_IDS,
} from "@/lib/db";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const store = await ensureStoreReady();

  const publishedCourses = store.courses.filter(
    (c) => c.published && !LEGACY_SEED_COURSE_IDS.has(c.id)
  );

  const courses = await Promise.all(
    publishedCourses.map(async (c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      subtitle: c.subtitle,
      description: c.description,
      level: c.level,
      durationWeeks: c.durationWeeks,
      priceInr: c.priceInr,
      priceUsd: c.priceUsd,
      category: c.category,
      batchName: c.batchName,
      scheduleText: c.scheduleText,
      unlocked: user
        ? await hasVerifiedActiveEnrollment(user.id, c.slug, user.role)
        : false,
    }))
  );

  return NextResponse.json(
    { courses },
    { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" } }
  );
}
