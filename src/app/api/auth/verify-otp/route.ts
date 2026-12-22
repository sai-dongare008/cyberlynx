import { NextResponse } from "next/server";

const GOOGLE_ONLY_MESSAGE =
  "OTP verification is disabled; student accounts authenticate via verified Google Sign-In.";

export async function POST() {
  return NextResponse.json({ error: GOOGLE_ONLY_MESSAGE }, { status: 410 });
}

export async function PUT() {
  return NextResponse.json({ error: GOOGLE_ONLY_MESSAGE }, { status: 410 });
}
