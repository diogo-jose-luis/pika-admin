"use client";

import { useAuth } from "@/context/AuthContext";
import { markAuthBounce } from "@/lib/browser-session";
import { defaultRouteForNivel } from "@/lib/permissions";
import { useEffect } from "react";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, token } = useAuth();

  useEffect(() => {
    if (loading || !user || !token) return;
    markAuthBounce();
    window.location.replace(defaultRouteForNivel(user.nivel));
  }, [loading, user, token]);

  if (loading || (user && token)) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-white text-neutral-900">
        <span
          className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 border-t-[#f96100]"
          aria-hidden
        />
        <p className="text-sm font-medium">
          {loading ? "A restaurar a sessão…" : "A abrir o painel…"}
        </p>
      </div>
    );
  }

  return children;
}
