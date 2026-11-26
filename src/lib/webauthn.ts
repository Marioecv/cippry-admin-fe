// WebAuthn / FIDO2 ceremonies (AAL3) using @simplewebauthn/browser.

import {
  startAuthentication,
  startRegistration,
  WebAuthnError,
} from "@simplewebauthn/browser";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";

import { apiFetch } from "./api";
import type {
  LoginVerifyResponse,
  WebAuthnLoginOptions,
  WebAuthnRegisterOptions,
} from "./types";

export class WebAuthnFlowError extends Error {
  // Human-friendly, localized message safe to show in the UI.
  constructor(message: string) {
    super(message);
    this.name = "WebAuthnFlowError";
  }
}

const SYNCABLE_HINT =
  "Debes usar Windows Hello / Touch ID de este equipo o una llave FIDO2.";

function isSyncableRejection(message: string): boolean {
  const l = message.toLowerCase();
  return (
    l.includes("sincroniz") || // sincronizable
    l.includes("syncable") ||
    l.includes("multi-dispositivo") ||
    l.includes("multi-device") ||
    l.includes("multidevice") ||
    l.includes("backup")
  );
}

function friendlyBrowserError(err: unknown): string {
  if (err instanceof WebAuthnError) {
    switch (err.name) {
      case "AbortError":
      case "NotAllowedError":
        return "Operación cancelada o no permitida. Vuelve a intentarlo.";
      case "InvalidStateError":
        return "Este autenticador ya está registrado en tu cuenta.";
      case "NotSupportedError":
        return "Este dispositivo no soporta el tipo de autenticador requerido.";
      case "SecurityError":
        // `SecurityError` cubre dos casos muy distintos; no asumir "falta HTTPS".
        if (err.code === "ERROR_INVALID_RP_ID") {
          return `Configuración inválida: ${err.message}. El rpId del backend debe ser "${location.hostname}" o un sufijo registrable suyo.`;
        }
        if (err.code === "ERROR_INVALID_DOMAIN") {
          return `Dominio inválido para WebAuthn (${location.hostname}). Usa un nombre de dominio, no una IP.`;
        }
        return "Error de seguridad: WebAuthn requiere HTTPS (o localhost).";
      default:
        return err.message || "No se pudo completar la operación WebAuthn.";
    }
  }
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "AbortError") {
      return "Operación cancelada o no permitida. Vuelve a intentarlo.";
    }
    return err.message;
  }
  return "No se pudo completar la operación WebAuthn.";
}

/**
 * Usernameless (discoverable credential) login ceremony.
 * The browser shows the platform passkey picker; user verifies with biometrics/PIN.
 */
export async function performLogin(): Promise<LoginVerifyResponse> {
  const { options, state } = await apiFetch<WebAuthnLoginOptions>(
    "/admin/webauthn/login/options",
    { method: "POST", skipAuth: true }
  );

  let credential;
  try {
    credential = await startAuthentication({
      optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
    });
  } catch (err) {
    throw new WebAuthnFlowError(friendlyBrowserError(err));
  }

  try {
    return await apiFetch<LoginVerifyResponse>(
      "/admin/webauthn/login/verify",
      { method: "POST", skipAuth: true, body: { state, credential } }
    );
  } catch (err) {
    // The backend may reject unknown/unrecognized credentials here.
    throw normalizeVerifyError(err);
  }
}

/**
 * Register a new authenticator.
 *  - With `enrollmentToken`: first authenticator of a freshly created admin (unauthenticated).
 *  - Without it: add a 2nd authenticator to the currently authenticated account.
 */
export async function performRegistration(
  enrollmentToken?: string
): Promise<void> {
  const hasToken = Boolean(enrollmentToken);

  const { options, state } = await apiFetch<WebAuthnRegisterOptions>(
    "/admin/webauthn/register/options",
    {
      method: "POST",
      skipAuth: hasToken,
      body: hasToken ? { enrollment_token: enrollmentToken } : {},
    }
  );

  let credential;
  try {
    credential = await startRegistration({
      optionsJSON: options as unknown as PublicKeyCredentialCreationOptionsJSON,
    });
  } catch (err) {
    throw new WebAuthnFlowError(friendlyBrowserError(err));
  }

  try {
    await apiFetch("/admin/webauthn/register/verify", {
      method: "POST",
      skipAuth: hasToken,
      body: hasToken
        ? { state, credential, enrollment_token: enrollmentToken }
        : { state, credential },
    });
  } catch (err) {
    throw normalizeVerifyError(err);
  }
}

function normalizeVerifyError(err: unknown): Error {
  const message =
    err instanceof Error ? err.message : "No se pudo verificar la credencial.";
  if (isSyncableRejection(message)) {
    return new WebAuthnFlowError(SYNCABLE_HINT);
  }
  return err instanceof Error ? err : new WebAuthnFlowError(message);
}
