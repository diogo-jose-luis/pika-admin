"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import axios, { AxiosError } from "axios";
import type { AuthUser } from "@/lib/auth-types";
import { parseAuthUser, unwrapApiData } from "@/lib/auth-types";
import {
  clearAuthBounce,
  clearSessionCookie,
  clearStoredSession,
  consumeAuthBounce,
  readStoredSession,
  syncSessionCookie,
  writeStoredSession,
} from "@/lib/browser-session";
import { IS_STATIC_EXPORT, resolveApiBaseUrl, resolveBrowserApiBaseUrl } from "@/lib/apiBaseUrl";
import { FORCE_LOGOUT_QUERY } from "@/lib/session-user";
import { CHUNK_RELOAD_KEY } from "@/lib/storage-keys";

interface AuthType {
  user: AuthUser | null;
  token: string | null;
  api_base_url: string;
  http: ReturnType<typeof axios.create>;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthType | null>(null);

async function persistSession(token: string, user: AuthUser) {
  writeStoredSession(token, user);
  if (IS_STATIC_EXPORT) return;
  const ok = await syncSessionCookie(token, user);
  if (!ok) {
    clearStoredSession();
    throw new Error("Não foi possível gravar a sessão neste navegador.");
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const isLoggingOutRef = useRef(false);

  const api_base_url = resolveApiBaseUrl();
  const api_url = resolveBrowserApiBaseUrl();

  useEffect(() => {
    let cancelled = false;

    try {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      const url = new URL(window.location.href);
      if (url.searchParams.has("_pika")) {
        url.searchParams.delete("_pika");
        const search = url.searchParams.toString();
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${search ? `?${search}` : ""}${url.hash}`,
        );
      }
    } catch {
      /* ignore */
    }

    (async () => {
      const onLogin =
        typeof window !== "undefined" &&
        window.location.pathname.startsWith("/login");

      if (onLogin && consumeAuthBounce()) {
        clearStoredSession();
        await clearSessionCookie();
        const url = new URL(window.location.href);
        url.searchParams.set("sessao", "expirada");
        window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
        if (!cancelled) setLoading(false);
        return;
      }

      const stored = readStoredSession();
      if (!stored) {
        if (!cancelled) setLoading(false);
        return;
      }

      const synced = await syncSessionCookie(stored.token, stored.user);
      if (cancelled) return;
      // No painel o documento já passou no middleware, por isso a sessão
      // local continua válida mesmo se a renovação do cookie falhar.
      // No login só publicamos o utilizador depois do cookie existir,
      // senão o layout navega e o middleware devolve à página de entrada.
      if (synced || !onLogin) {
        setToken(stored.token);
        setUser(stored.user);
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const http = useMemo(
    () =>
      axios.create({
        baseURL: api_url,
      }),
    [api_url],
  );

  if (typeof window !== "undefined") {
    if (token) {
      http.defaults.headers.common.Authorization = `Bearer ${token}`;
    } else {
      delete http.defaults.headers.common.Authorization;
    }
  }

  const logout = useCallback(() => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    const currentToken = token;
    clearStoredSession();
    clearAuthBounce();
    setToken(null);
    setUser(null);

    void (async () => {
      if (currentToken) {
        void http.post("/logout", undefined, {
          headers: { Authorization: `Bearer ${currentToken}` },
        }).catch(() => undefined);
      }
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 1500);
      await clearSessionCookie(controller.signal);
      window.clearTimeout(timer);
      window.location.replace(`/login?${FORCE_LOGOUT_QUERY}=1`);
    })();
  }, [http, token]);

  useEffect(() => {
    const interceptorId = http.interceptors.response.use(
      (response) => response,
      (error: AxiosError<{ message?: string; error?: string }>) => {
        const status = error?.response?.status;
        const isLoginPage =
          typeof window !== "undefined" &&
          window.location.pathname.startsWith("/login");

        if ((status === 401 || status === 419) && !isLoginPage) {
          logout();
        }

        return Promise.reject(error);
      },
    );

    return () => {
      http.interceptors.response.eject(interceptorId);
    };
  }, [http, logout]);

  const login = async (email: string, password: string) => {
    const { data } = await http.post("/login", { email, password });
    const payload = unwrapApiData<{ token: string; user: AuthUser }>(data);
    if (!payload?.token || !payload.user) {
      throw new Error("Resposta de login inválida.");
    }
    const authUser = parseAuthUser(payload.user);
    if (!authUser) {
      throw new Error("Dados do utilizador inválidos.");
    }
    clearAuthBounce();
    // O layout do login redireciona assim que user e token existem.
    // O cookie tem de estar gravado antes disso: sem ele o middleware
    // manda de volta para /login e a sessão acabada de criar é apagada.
    await persistSession(payload.token, authUser);
    setToken(payload.token);
    setUser(authUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        http,
        loading,
        logout,
        login,
        setUser,
        api_base_url,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be inside AuthProvider");
  return context;
};
