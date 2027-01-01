import { NextResponse } from "next/server";

const CREDENTIAL_ONLY_MESSAGE =
  "Password reset is disabled. Contact Learnkot Admin if your login password needs updating.";

export async function POST() {
  return NextResponse.json({ error: CREDENTIAL_ONLY_MESSAGE }, { status: 410 });
}

export async function PUT() {
  return NextResponse.json({ error: CREDENTIAL_ONLY_MESSAGE }, { status: 410 });
}
