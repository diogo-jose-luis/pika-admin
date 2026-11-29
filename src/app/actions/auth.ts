"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { expireSessionCookies } from "@/lib/session-user";

/** Limpa cookies de sessão (complementar ao logout no cliente). */
export async function logoutAction() {
  const jar = await cookies();
  expireSessionCookies(jar);
  redirect("/login");
}
