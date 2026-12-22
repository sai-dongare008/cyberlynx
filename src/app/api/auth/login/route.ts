import { NextResponse } from "next/server";

const GOOGLE_ONLY_MESSAGE =
  "Student authentication is restricted to Google Sign-In at /login.";

export async function POST() {
  return NextResponse.json({ error: GOOGLE_ONLY_MESSAGE }, { status: 410 });
}
