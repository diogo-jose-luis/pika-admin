import { parseAuthUser } from "@/lib/auth-types";
import {
  expireSessionCookies,
  serializeSessionUserFromAuth,
  writeSessionCookies,
} from "@/lib/session-user";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const record = body as { token?: string; user?: unknown };
  const token =
    typeof record.token === "string" ? record.token.trim() : "";
  const user = parseAuthUser(record.user);

  if (!token || !user) {
    return NextResponse.json(
      { error: "Token e utilizador são obrigatórios." },
      { status: 400 },
    );
  }

  const response = NextResponse.json({ ok: true });
  writeSessionCookies(response.cookies, token, serializeSessionUserFromAuth(user));
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  expireSessionCookies(response.cookies);
  return response;
}
