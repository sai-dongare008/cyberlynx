import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { COURSES_CATALOG, DEFAULT_COUPONS, INSTRUCTORS_CATALOG } from "../src/lib/cyberlynx-data";

const prisma = new PrismaClient();

async function main() {
  const studentPasswordHash = await hash("CyberLynx@2026!");
  const adminPasswordHash = await hash("cyberlynx001");

  const admin = await prisma.user.upsert({
    where: { email: "admin@cyberlynx.com" },
    update: { username: "cyberlynx", passwordHash: adminPasswordHash },
    create: {
      email: "admin@cyberlynx.com",
      username: "cyberlynx",
      name: "CyberLynx Admin",
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      emailVerified: true,
      certifications: ["CISSP", "OSCP"],
    },
  });

  await prisma.user.upsert({
    where: { email: "student@cyberlynx.com" },
    update: {},
    create: {
      email: "student@cyberlynx.com",
      name: "Aria Sharma",
      passwordHash: studentPasswordHash,
      role: "STUDENT",
      emailVerified: true,
    },
  });

  for (const inst of INSTRUCTORS_CATALOG) {
    await prisma.user.upsert({
      where: { email: `${inst.id}@cyberlynx.com` },
      update: {},
      create: {
        id: inst.id,
        email: `${inst.id}@cyberlynx.com`,
        name: inst.name,
        passwordHash: adminPasswordHash,
        role: "INSTRUCTOR",
        emailVerified: true,
        bio: inst.bio,
        certifications: inst.certifications,
      },
    });
  }

  for (const c of COURSES_CATALOG) {
    const course = await prisma.course.upsert({
      where: { slug: c.slug },
      update: { priceInr: c.priceInr, priceUsd: c.priceUsd },
      create: {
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
        syllabusJson: c.syllabus as unknown as object,
        instructorId: admin.id,
      },
    });

    await prisma.batch.create({
      data: {
        courseId: course.id,
        name: c.batchName,
        startDate: new Date(c.batchStart),
        endDate: new Date(new Date(c.batchStart).getTime() + c.durationWeeks * 7 * 86400000),
        scheduleText: c.scheduleText,
        maxSeats: 40,
      },
    }).catch(() => {});
  }

  for (const coupon of DEFAULT_COUPONS) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: {},
      create: {
        code: coupon.code,
        discountPct: coupon.discountPct,
        maxDiscountInr: coupon.maxDiscountInr,
        active: coupon.active,
      },
    });
  }

  console.log("CyberLynx PostgreSQL seed completed.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
