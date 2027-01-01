import { NextResponse } from "next/server";

const CREDENTIAL_ONLY_MESSAGE =
  "Google authentication is disabled. Please login with your credentials at /login.";

export async function POST() {
  return NextResponse.json({ error: CREDENTIAL_ONLY_MESSAGE }, { status: 410 });
}
