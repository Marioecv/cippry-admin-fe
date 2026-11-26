// Framework-agnostic session/token store.
//
// AAL3 session policy:
//  - Token is kept in memory and mirrored to sessionStorage (NOT localStorage),
//    so it never persists across browser restarts.
//  - Absolute expiry: 12h (enforced by backend `absolute_expires_at`, mirrored here).
//  - Inactivity expiry: 15min of no user activity.
//
// The store is a tiny event emitter so the HTTP client (non-React) and the
// React AuthProvider can both react to session changes.

const STORAGE_KEY = "cippry_admin_session";
const INACTIVITY_MS = 15 * 60 * 1000; // 15 minutes

export type SessionReason =
  | "manual" // explicit logout
  | "inactive" // 15 min inactivity
  | "expired" // 12h absolute expiry
  | "reauthentication"; // backend demanded re-auth (401)

export interface StoredSession {
  accessToken: string;
  absoluteExpiresAt: number; // epoch ms
  lastActivityAt: number; // epoch ms
}

type Listener = () => void;

let current: StoredSession | null = null;
const listeners = new Set<Listener>();

function isBrowser() {
  return typeof window !== "undefined";
}

function persist() {
  if (!isBrowser()) return;
  try {
    if (current) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // sessionStorage may be unavailable (private mode); memory still works.
  }
}

function loadFromStorage(): StoredSession | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

function emit() {
  listeners.forEach((l) => l());
}

// Hydrate memory from sessionStorage on module load (client only).
if (isBrowser()) {
  current = loadFromStorage();
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setSession(input: {
  accessToken: string;
  absoluteExpiresAt: number;
}) {
  current = {
    accessToken: input.accessToken,
    absoluteExpiresAt: input.absoluteExpiresAt,
    lastActivityAt: Date.now(),
  };
  persist();
  emit();
}

export function clearSession() {
  if (current === null) return;
  current = null;
  persist();
  emit();
}

export function getToken(): string | null {
  if (!current) return null;
  if (isSessionExpired()) return null;
  return current.accessToken;
}

export function getSession(): StoredSession | null {
  return current;
}

export function touch() {
  if (!current) return;
  current.lastActivityAt = Date.now();
  persist();
}

export function isSessionExpired(): SessionReason | null {
  if (!current) return null;
  const now = Date.now();
  if (now >= current.absoluteExpiresAt) return "expired";
  if (now - current.lastActivityAt >= INACTIVITY_MS) return "inactive";
  return null;
}

export { INACTIVITY_MS };
