import { NextResponse } from "next/server";

const GOOGLE_ONLY_MESSAGE =
  "Account creation is handled automatically via Google Sign-In at /login.";

export async function POST() {
  return NextResponse.json({ error: GOOGLE_ONLY_MESSAGE }, { status: 410 });
}
