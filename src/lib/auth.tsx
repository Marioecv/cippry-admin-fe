"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { apiFetch } from "./api";
import { SESSION_EXPIRED_EVENT } from "./api";
import {
  clearSession,
  getSession,
  getToken,
  isSessionExpired,
  setSession,
  subscribe,
  touch,
  type SessionReason,
} from "./session";
import type { LoginVerifyResponse, Me, Role } from "./types";
import { performLogin } from "./webauthn";

interface AuthContextValue {
  isReady: boolean; // finished initial hydration/me check
  isAuthenticated: boolean;
  me: Me | null;
  role: Role | null;
  isSuperuser: boolean;
  login: () => Promise<void>;
  logout: (reason?: SessionReason) => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const REASON_MESSAGES: Record<SessionReason, string> = {
  manual: "Sesión cerrada.",
  inactive: "Sesión cerrada por inactividad (15 min).",
  expired: "La sesión expiró (límite de 12 h). Vuelve a iniciar sesión.",
  reauthentication: "Debes volver a autenticarte.",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const absoluteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (inactivityTimer.current) clearTimeout(inactivityTimer.current);
    if (absoluteTimer.current) clearTimeout(absoluteTimer.current);
    inactivityTimer.current = null;
    absoluteTimer.current = null;
  }, []);

  const doLogout = useCallback(
    async (reason: SessionReason = "manual") => {
      clearTimers();
      // Best-effort server-side invalidation only for explicit logout.
      if (reason === "manual" && getToken()) {
        try {
          await apiFetch("/admin/logout", { method: "POST" });
        } catch {
          // ignore network/expired errors on logout
        }
      }
      clearSession();
      setMe(null);
      setAuthed(false);
      if (reason !== "manual") {
        toast.error(REASON_MESSAGES[reason]);
      }
      router.replace("/login");
    },
    [clearTimers, router]
  );

  // Arm/refresh the inactivity + absolute expiry timers based on stored session.
  const scheduleTimers = useCallback(() => {
    clearTimers();
    const session = getSession();
    if (!session) return;
    const now = Date.now();
    const untilInactive = 15 * 60 * 1000 - (now - session.lastActivityAt);
    const untilAbsolute = session.absoluteExpiresAt - now;

    inactivityTimer.current = setTimeout(
      () => void doLogout("inactive"),
      Math.max(0, untilInactive)
    );
    absoluteTimer.current = setTimeout(
      () => void doLogout("expired"),
      Math.max(0, untilAbsolute)
    );
  }, [clearTimers, doLogout]);

  const refreshMe = useCallback(async () => {
    const data = await apiFetch<Me>("/admin/me");
    setMe(data);
    setAuthed(true);
  }, []);

  const login = useCallback(async () => {
    const result: LoginVerifyResponse = await performLogin();
    const rawAbs = result.absolute_expires_at;
    // Backend may send epoch seconds (number) or ISO string.
    const absoluteExpiresAt = rawAbs
      ? typeof rawAbs === "number"
        ? rawAbs * 1000
        : new Date(rawAbs).getTime()
      : Date.now() + (result.expires_in ?? 12 * 3600) * 1000;
    setSession({ accessToken: result.access_token, absoluteExpiresAt });
    await refreshMe();
    scheduleTimers();
  }, [refreshMe, scheduleTimers]);

  // Initial hydration: if a valid token exists in sessionStorage, load /me.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const expired = isSessionExpired();
      if (getToken() && !expired) {
        try {
          await refreshMe();
          scheduleTimers();
        } catch {
          clearSession();
        }
      } else if (expired) {
        clearSession();
      }
      if (!cancelled) setIsReady(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to forced logout events broadcast by the HTTP client (401 handling).
  useEffect(() => {
    const handler = (e: Event) => {
      const reason =
        (e as CustomEvent<{ reason?: SessionReason }>).detail?.reason ??
        "reauthentication";
      void doLogout(reason);
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handler);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handler);
  }, [doLogout]);

  // Keep timers in sync with cross-tab/session store changes.
  useEffect(() => subscribe(() => scheduleTimers()), [scheduleTimers]);

  // Track user activity to reset the inactivity window.
  useEffect(() => {
    if (!authed) return;
    const onActivity = () => {
      touch();
      scheduleTimers();
    };
    const events: (keyof WindowEventMap)[] = [
      "mousedown",
      "keydown",
      "scroll",
      "touchstart",
    ];
    events.forEach((ev) =>
      window.addEventListener(ev, onActivity, { passive: true })
    );
    return () =>
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
  }, [authed, scheduleTimers]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isReady,
      isAuthenticated: authed,
      me,
      role: me?.role ?? null,
      isSuperuser: me?.role === "superuser",
      login,
      logout: doLogout,
      refreshMe,
    }),
    [isReady, authed, me, login, doLogout, refreshMe]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
