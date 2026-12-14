"use client";

import React, { use } from "react";
import { MaterialStudio } from "@/components/MaterialStudio";

export default function LearnCoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return <MaterialStudio slug={slug} />;
}
