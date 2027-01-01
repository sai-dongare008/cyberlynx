import { NextResponse } from "next/server";

const CREDENTIAL_ONLY_MESSAGE =
  "Self-registration is disabled. Please login with your approved credentials at /login.";

export async function POST() {
  return NextResponse.json({ error: CREDENTIAL_ONLY_MESSAGE }, { status: 410 });
}
