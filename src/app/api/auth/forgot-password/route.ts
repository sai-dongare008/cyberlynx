import { NextResponse } from "next/server";

const GOOGLE_ONLY_MESSAGE =
  "Password reset is disabled because student accounts use Google Sign-In only.";

export async function POST() {
  return NextResponse.json({ error: GOOGLE_ONLY_MESSAGE }, { status: 410 });
}

export async function PUT() {
  return NextResponse.json({ error: GOOGLE_ONLY_MESSAGE }, { status: 410 });
}
