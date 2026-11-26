// Central HTTP client with an Authorization interceptor and global 401/403 handling.

import { clearSession, getToken, touch } from "./session";

// All API requests go through the Next.js rewrite proxy (`/api/:path*` →
// https://admin-be.cippry.cl/:path*). This avoids CORS issues entirely
// since the browser only ever talks to the same origin.
export const API_BASE_URL = "/api";

export type ApiErrorKind =
  | "unauthorized" // 401 -> must re-login
  | "forbidden" // 403 -> needs superuser
  | "conflict" // 409 -> duplicate
  | "validation" // 400 -> invalid fields
  | "not_found" // 404
  | "network" // fetch failed
  | "http"; // any other non-2xx

export class ApiError extends Error {
  status: number;
  kind: ApiErrorKind;
  body: unknown;

  constructor(
    message: string,
    status: number,
    kind: ApiErrorKind,
    body: unknown
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.kind = kind;
    this.body = body;
  }
}

// Broadcast a forced logout so the AuthProvider can redirect to /login.
export const SESSION_EXPIRED_EVENT = "cippry:session-expired";

function dispatchSessionExpired(reason: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { reason } })
    );
  }
}

function extractMessage(body: unknown): string {
  if (!body) return "";
  if (typeof body === "string") {
    // Flask/Werkzeug error pages arrive as text/html: never surface raw markup.
    const trimmed = body.trimStart();
    if (trimmed.startsWith("<")) return "";
    return body;
  }
  if (typeof body === "object") {
    const b = body as Record<string, unknown>;
    const candidate = b.detail ?? b.message ?? b.error;
    if (typeof candidate === "string") return candidate;
    if (candidate && typeof candidate === "object") {
      const inner = candidate as Record<string, unknown>;
      if (typeof inner.message === "string") return inner.message;
    }
  }
  return "";
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  // When true, do NOT attach the Bearer token (used for enrollment flows).
  skipAuth?: boolean;
  // Explicit bearer override (e.g. enrollment_token flows never use this,
  // but kept for completeness).
  token?: string | null;
  signal?: AbortSignal;
}

function buildUrl(
  path: string,
  query?: RequestOptions["query"]
): string {
  // Support both absolute URLs and relative paths (the default `/api` proxy).
  const base = path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
  if (!query) return base;
  // Use URLSearchParams for relative paths (new URL requires an origin).
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: RequestOptions = {}
): Promise<T> {
  const { method = "GET", body, query, skipAuth, token, signal } = opts;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (!skipAuth) {
    const bearer = token ?? getToken();
    if (bearer) {
      headers.Authorization = `Bearer ${bearer}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(
      "No se pudo conectar con el servidor.",
      0,
      "network",
      null
    );
  }

  // Any successful, authenticated request counts as user activity.
  if (!skipAuth) touch();

  const isJson = res.headers
    .get("content-type")
    ?.includes("application/json");
  const parsed: unknown = isJson
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (res.ok) {
    return parsed as T;
  }

  const message = extractMessage(parsed) || res.statusText;

  if (res.status === 401) {
    // Forced re-auth (inactivity / absolute expiry / reauth) -> hard logout.
    const lower = message.toLowerCase();
    const reason =
      lower.includes("reauthentication")
        ? "reauthentication"
        : lower.includes("inactive")
          ? "inactive"
          : lower.includes("expired")
            ? "expired"
            : "reauthentication";
    clearSession();
    dispatchSessionExpired(reason);
    throw new ApiError(message || "Sesión no válida.", 401, "unauthorized", parsed);
  }

  if (res.status === 403) {
    throw new ApiError(
      message || "Se requieren privilegios de superuser.",
      403,
      "forbidden",
      parsed
    );
  }

  if (res.status === 409) {
    throw new ApiError(message || "Registro duplicado.", 409, "conflict", parsed);
  }

  if (res.status === 400) {
    throw new ApiError(message || "Datos inválidos.", 400, "validation", parsed);
  }

  if (res.status === 404) {
    throw new ApiError(message || "No encontrado.", 404, "not_found", parsed);
  }

  throw new ApiError(message || "Error del servidor.", res.status, "http", parsed);
}
