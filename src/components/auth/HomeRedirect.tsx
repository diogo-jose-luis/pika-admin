"use client";

import { useAuth } from "@/context/AuthContext";
import { clearAuthBounce, markAuthBounce } from "@/lib/browser-session";
import { defaultRouteForNivel } from "@/lib/permissions";
import { FORCE_LOGOUT_QUERY } from "@/lib/session-user";
import { useEffect } from "react";
import { FaIcon } from "@/components/ui/FaIcon";

export function HomeRedirect() {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user) {
      clearAuthBounce();
      markAuthBounce();
      window.location.replace(defaultRouteForNivel(user.nivel));
      return;
    }
    window.location.replace(`/login?${FORCE_LOGOUT_QUERY}=1`);
  }, [loading, user]);

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 bg-pika-page text-pika-muted">
      <FaIcon name="spinner" className="h-8 w-8 animate-spin text-pika-primary" />
      <p className="text-sm font-medium">A redirecionar…</p>
    </div>
  );
}
