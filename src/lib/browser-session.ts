import { parseAuthUser, type AuthUser } from "@/lib/auth-types";
import { IS_STATIC_EXPORT } from "@/lib/apiBaseUrl";
import {
  AUTH_BOUNCE_KEY,
  STORAGE_TOKEN,
  STORAGE_USER,
} from "@/lib/storage-keys";

export function readStoredSession(): { token: string; user: AuthUser } | null {
  try {
    const token = localStorage.getItem(STORAGE_TOKEN)?.trim() ?? "";
    const raw = localStorage.getItem(STORAGE_USER);
    if (!token || !raw) return null;
    const user = parseAuthUser(JSON.parse(raw));
    if (!user) {
      clearStoredSession();
      return null;
    }
    return { token, user };
  } catch {
    clearStoredSession();
    return null;
  }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(STORAGE_TOKEN);
    localStorage.removeItem(STORAGE_USER);
  } catch {
    /* modo privado / storage bloqueado */
  }
}

export function writeStoredSession(token: string, user: AuthUser) {
  localStorage.setItem(STORAGE_TOKEN, token);
  localStorage.setItem(STORAGE_USER, JSON.stringify(user));
}

export function markAuthBounce() {
  try {
    sessionStorage.setItem(AUTH_BOUNCE_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function clearAuthBounce() {
  try {
    sessionStorage.removeItem(AUTH_BOUNCE_KEY);
  } catch {
    /* ignore */
  }
}

/** true quando o login já tentou entrar no painel e o browser voltou atrás. */
export function consumeAuthBounce(): boolean {
  try {
    if (sessionStorage.getItem(AUTH_BOUNCE_KEY) !== "1") return false;
    sessionStorage.removeItem(AUTH_BOUNCE_KEY);
    return true;
  } catch {
    return false;
  }
}

export async function syncSessionCookie(
  token: string,
  user: AuthUser,
): Promise<boolean> {
  if (IS_STATIC_EXPORT) return true;
  try {
    const response = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ token, user }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function clearSessionCookie(signal?: AbortSignal): Promise<void> {
  if (IS_STATIC_EXPORT) return;
  try {
    await fetch("/api/auth/session", {
      method: "DELETE",
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
  } catch {
    /* abortado ou rede; o pedido /login?sair=1 ainda limpa os cookies */
  }
}
