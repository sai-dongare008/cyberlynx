import { NextResponse } from "next/server";

const CREDENTIAL_ONLY_MESSAGE =
  "OTP verification is disabled; student accounts use credential login at /login.";

export async function POST() {
  return NextResponse.json({ error: CREDENTIAL_ONLY_MESSAGE }, { status: 410 });
}

export async function PUT() {
  return NextResponse.json({ error: CREDENTIAL_ONLY_MESSAGE }, { status: 410 });
}
