import { NextRequest, NextResponse } from "next/server";
import {
  clearAdminCookie,
  createAdminCookie,
  getAdminCredentials,
  isAdminAuthenticated,
} from "@/lib/auth";
import { getStorageMode } from "@/lib/store";

export async function GET() {
  const authenticated = await isAdminAuthenticated();
  return NextResponse.json({
    authenticated,
    storageMode: getStorageMode(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { username, password } = body as { username?: string; password?: string };
    const creds = getAdminCredentials();

    if (username === creds.username && password === creds.password) {
      await createAdminCookie(username);
      return NextResponse.json({ ok: true, username });
    }
    return NextResponse.json({ error: "帳號或密碼錯誤" }, { status: 401 });
  } catch {
    return NextResponse.json({ error: "無效的登入請求" }, { status: 400 });
  }
}

export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json({ ok: true });
}
