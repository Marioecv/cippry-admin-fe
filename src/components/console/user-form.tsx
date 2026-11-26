"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FkSelect } from "@/components/geo/fk-select";
import { Field } from "@/components/geo/section-ui";
import {
  ConfirmDialog,
  FieldError,
  InlineNotice,
  Panel,
  ToggleRow,
} from "@/components/console/console-ui";
import { ApiError } from "@/lib/api";
import { updateServiceUser } from "@/lib/console";
import {
  useCapabilityOptions,
  useCountryOptions,
  useCurrencyOptions,
  useHostCategoryOptions,
  useLanguageOptions,
} from "@/lib/hooks";
import {
  USER_TYPES,
  type ServiceUserDetail,
  type ServiceUserGeo,
  type ServiceUserPatch,
  type UserEditableField,
} from "@/lib/types";

type ScalarKind = "text" | "textarea" | "date";

interface ScalarDesc {
  name: UserEditableField;
  label: string;
  kind: ScalarKind;
  required?: boolean;
  wide?: boolean;
}

const PROFILE_FIELDS: ScalarDesc[] = [
  { name: "name", label: "Nombre", kind: "text", required: true },
  { name: "last_names", label: "Apellidos", kind: "text" },
  { name: "email", label: "Email", kind: "text", required: true },
  { name: "phone", label: "Teléfono", kind: "text" },
  { name: "birthdate", label: "Fecha de nacimiento", kind: "date" },
  { name: "location", label: "Ubicación", kind: "text" },
  { name: "profile_picture", label: "Foto de perfil (URL)", kind: "text" },
  { name: "bio", label: "Bio", kind: "textarea", wide: true },
];

const ADMIN_FIELDS: ScalarDesc[] = [
  { name: "admin_notes", label: "Notas internas", kind: "textarea", wide: true },
];

const ALL_SCALARS = [...PROFILE_FIELDS, ...ADMIN_FIELDS];

const USER_TYPE_OPTIONS = USER_TYPES.map((t) => ({ id: t, label: t }));

/** Structured-residence FKs: numeric ids, with the resolved breadcrumb
 *  from `user.geo` shown read-only next to each input. */
const GEO_ID_FIELDS: {
  name: UserEditableField;
  label: string;
  display: keyof ServiceUserGeo;
}[] = [
  {
    name: "admin_area_1_id",
    label: "Admin area 1 (ID)",
    display: "admin_area_1_display",
  },
  {
    name: "admin_area_2_id",
    label: "Admin area 2 (ID)",
    display: "admin_area_2_display",
  },
  {
    name: "municipality_id",
    label: "Municipio (ID)",
    display: "municipality_display",
  },
  { name: "place_id", label: "Lugar (ID)", display: "place_display" },
];

/** Legal consents: editable only for data correction; every change is audited. */
const CONSENT_FLAGS: {
  name: UserEditableField;
  label: string;
  hint: string;
}[] = [
  {
    name: "accepts_terms",
    label: "Acepta términos",
    hint: "El usuario declaró aceptar los términos de servicio.",
  },
  {
    name: "accepts_privacy_policy",
    label: "Acepta política de privacidad",
    hint: "El usuario declaró aceptar la política de privacidad.",
  },
  {
    name: "declared_adult",
    label: "Declaró ser mayor de edad",
    hint: "El usuario declaró tener la mayoría de edad legal.",
  },
];

/** Sensitive flags: flipping them requires an explicit confirmation. */
const SENSITIVE_FLAGS: {
  name: UserEditableField;
  label: string;
  hint: string;
}[] = [
  {
    name: "verified_email",
    label: "Email verificado",
    hint: "Marca el email como verificado sin pasar por el flujo de verificación.",
  },
  {
    name: "verified_phone",
    label: "Teléfono verificado",
    hint: "Marca el teléfono como verificado sin pasar por el flujo de verificación.",
  },
  {
    name: "gov_id_verified",
    label: "Identidad verificada",
    hint: "Marca la identidad (documento) como verificada.",
  },
];

const NORMAL_FLAGS: {
  name: UserEditableField;
  label: string;
  hint: string;
}[] = [
  {
    name: "is_host",
    label: "Es anfitrión",
    hint: "Indica si el usuario tiene alojamientos publicados.",
  },
  {
    name: "email_notifications_enabled",
    label: "Notificaciones por email",
    hint: "Activa o desactiva los correos transaccionales.",
  },
];

function toInput(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function scalarState(u: ServiceUserDetail): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of ALL_SCALARS) out[d.name] = toInput(u[d.name]);
  return out;
}

function flagState(u: ServiceUserDetail): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const f of [...SENSITIVE_FLAGS, ...NORMAL_FLAGS, ...CONSENT_FLAGS]) {
    out[f.name] = Boolean(u[f.name]);
  }
  return out;
}

function geoIdState(u: ServiceUserDetail): Record<string, string> {
  const out: Record<string, string> = {};
  for (const g of GEO_ID_FIELDS) out[g.name] = toInput(u[g.name]);
  return out;
}

export function UserEditForm({ user }: { user: ServiceUserDetail }) {
  const qc = useQueryClient();
  const countries = useCountryOptions();
  const languages = useLanguageOptions();
  const currencies = useCurrencyOptions();
  const capabilities = useCapabilityOptions();
  const hostCategories = useHostCategoryOptions();
  const [scalars, setScalars] = useState(() => scalarState(user));
  const [flags, setFlags] = useState(() => flagState(user));
  const [userType, setUserType] = useState(user.user_type ?? "guest");
  const [countryId, setCountryId] = useState(String(user.country_id ?? ""));
  const [geoIds, setGeoIds] = useState(() => geoIdState(user));
  const [prefLanguage, setPrefLanguage] = useState(
    user.preferred_language ?? ""
  );
  const [prefCurrency, setPrefCurrency] = useState(
    user.preferred_currency ?? ""
  );
  // El GET trae el display name ('Cippry'); al elegir una opción el valor
  // pasa a ser el `code` que espera el PATCH.
  const [hostCat, setHostCat] = useState(user.host_category ?? "");
  const [caps, setCaps] = useState<string[]>(user.capabilities ?? []);
  const [pendingFlag, setPendingFlag] = useState<{
    name: UserEditableField;
    label: string;
    next: boolean;
  } | null>(null);
  const [conflictField, setConflictField] = useState<string | null>(null);
  const [capsError, setCapsError] = useState<string | null>(null);
  const [catError, setCatError] = useState<string | null>(null);
  const lastPatch = useRef<ServiceUserPatch | null>(null);

  const reset = () => {
    setScalars(scalarState(user));
    setFlags(flagState(user));
    setUserType(user.user_type ?? "guest");
    setCountryId(String(user.country_id ?? ""));
    setGeoIds(geoIdState(user));
    setPrefLanguage(user.preferred_language ?? "");
    setPrefCurrency(user.preferred_currency ?? "");
    setHostCat(user.host_category ?? "");
    setCaps(user.capabilities ?? []);
    setConflictField(null);
    setCapsError(null);
    setCatError(null);
  };

  // `code` es el value enviado al PATCH; `name` el label mostrado. Se define
  // antes de buildPatch porque la comparación se hace contra el name.
  const hostCatOptions = (hostCategories.data ?? []).map((c) => ({
    id: c.code,
    label: c.name,
  }));

  const buildPatch = (): ServiceUserPatch => {
    const patch: ServiceUserPatch = {};

    for (const d of ALL_SCALARS) {
      const raw = (scalars[d.name] ?? "").trim();
      const original = (user[d.name] as string | null) ?? null;
      if (d.required && raw === "") {
        throw new Error(`“${d.label}” es obligatorio y no admite vacío.`);
      }
      const next = raw === "" ? null : raw;
      if (next !== original) patch[d.name] = next;
    }

    if (userType !== (user.user_type ?? "")) {
      patch.user_type = userType;
    }

    for (const f of [...SENSITIVE_FLAGS, ...NORMAL_FLAGS, ...CONSENT_FLAGS]) {
      const next = flags[f.name];
      if (next !== Boolean(user[f.name])) patch[f.name] = next;
    }

    // País de residencia: "" en el selector limpia la FK (null).
    const nextCountry = countryId === "" ? null : Number(countryId);
    if (nextCountry !== (user.country_id ?? null)) {
      patch.country_id = nextCountry;
    }

    // Catálogos: "" en el selector limpia la preferencia (null).
    const nextLang = prefLanguage === "" ? null : prefLanguage;
    if (nextLang !== (user.preferred_language ?? null)) {
      patch.preferred_language = nextLang;
    }
    const nextCurrency = prefCurrency === "" ? null : prefCurrency;
    if (nextCurrency !== (user.preferred_currency ?? null)) {
      patch.preferred_currency = nextCurrency;
    }

    // host_category: el GET trae el name legible; el PATCH espera el code.
    // Se compara por name para no reenviar la categoría vigente.
    const nextCatName =
      hostCat === ""
        ? null
        : (hostCatOptions.find((o) => o.id === hostCat)?.label ?? hostCat);
    if (nextCatName !== (user.host_category ?? null)) {
      patch.host_category = hostCat === "" ? null : hostCat;
    }

    // Capabilities: se compara sin importar el orden; un array vacío limpia.
    const sameCaps =
      [...(user.capabilities ?? [])].sort().join("|") ===
      [...caps].sort().join("|");
    if (!sameCaps) patch.capabilities = caps;

    // FKs geo: vacío => null (limpia); debe ser un entero positivo.
    for (const g of GEO_ID_FIELDS) {
      const raw = (geoIds[g.name] ?? "").trim();
      const original = (user[g.name] as number | null) ?? null;
      if (raw === "") {
        if (original !== null) patch[g.name] = null;
        continue;
      }
      const n = Number(raw);
      if (!Number.isInteger(n) || n <= 0) {
        throw new Error(`“${g.label}” debe ser un id numérico.`);
      }
      if (n !== original) patch[g.name] = n;
    }

    return patch;
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const patch = buildPatch();
      if (Object.keys(patch).length === 0) {
        throw new Error("No hay cambios para guardar.");
      }
      lastPatch.current = patch;
      return updateServiceUser(user.id, patch);
    },
    onSuccess: (updated) => {
      toast.success("Usuario actualizado.");
      setConflictField(null);
      setCapsError(null);
      setCatError(null);
      qc.setQueryData(["service-user", user.id], updated);
      qc.invalidateQueries({ queryKey: ["service-user", user.id] });
      qc.invalidateQueries({ queryKey: ["service-users"] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.kind === "conflict") {
        // Expected: {"error":"email o phone ya están en uso"}
        setConflictField(err.message);
        toast.error(err.message);
        return;
      }
      // Expected 400s: capabilities -> {"error", invalid, valid};
      // host_category -> {"error", valid}. Se muestra `error` tal cual.
      if (err instanceof ApiError && err.kind === "validation") {
        const sent = lastPatch.current ?? {};
        const body = err.body as { invalid?: unknown } | null;
        const invalid = Array.isArray(body?.invalid)
          ? (body.invalid as string[])
          : [];
        if ("capabilities" in sent) {
          setCapsError(
            invalid.length
              ? `${err.message} — inválidas: ${invalid.join(", ")}`
              : err.message
          );
        }
        if ("host_category" in sent) setCatError(err.message);
      }
      toast.error(
        err instanceof Error ? err.message : "No se pudo guardar el usuario."
      );
    },
  });

  const dirty = useMemo(() => {
    try {
      return Object.keys(buildPatch()).length > 0;
    } catch {
      return true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    scalars,
    flags,
    userType,
    countryId,
    geoIds,
    prefLanguage,
    prefCurrency,
    hostCat,
    caps,
    hostCategories.data,
    user,
  ]);

  // Capability chips: `code` es el value enviado al PATCH; `name` el label.
  // Codes del usuario ausentes del catálogo activo se muestran igual para
  // poder quitarlos (el BE rechaza codes inactivos al guardar).
  const capOptions = (capabilities.data ?? []).map((c) => ({
    id: c.code,
    label: c.name,
  }));
  const orphanCaps = caps.filter(
    (c) => !capOptions.some((o) => o.id === c)
  );
  const toggleCap = (code: string) => {
    setCapsError(null);
    setCaps((cs) =>
      cs.includes(code) ? cs.filter((x) => x !== code) : [...cs, code]
    );
  };

  const renderScalar = (d: ScalarDesc) => {
    const isConflictField = d.name === "email" || d.name === "phone";
    return (
      <div key={d.name} className={d.wide ? "sm:col-span-2" : undefined}>
        <Field label={d.required ? `${d.label} *` : d.label} htmlFor={d.name}>
          {d.kind === "textarea" ? (
            <Textarea
              id={d.name}
              value={scalars[d.name] ?? ""}
              onChange={(e) =>
                setScalars((s) => ({ ...s, [d.name]: e.target.value }))
              }
            />
          ) : (
            <Input
              id={d.name}
              type={d.kind === "date" ? "date" : "text"}
              value={scalars[d.name] ?? ""}
              onChange={(e) =>
                setScalars((s) => ({ ...s, [d.name]: e.target.value }))
              }
            />
          )}
        </Field>
        {isConflictField && conflictField && (
          <FieldError message={conflictField} />
        )}
      </div>
    );
  };

  const requestSensitiveToggle = (
    name: UserEditableField,
    label: string,
    next: boolean
  ) => setPendingFlag({ name, label, next });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <Panel title="Perfil">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PROFILE_FIELDS.map(renderScalar)}
        </div>
      </Panel>

      <Panel
        title="País y residencia"
        description="FKs al gazetteer; vacío limpia el campo. Los breadcrumbs son los nombres resueltos en el backend."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Field label="País de residencia">
              <FkSelect
                value={countryId}
                onChange={setCountryId}
                options={(countries.data ?? []).map((c) => ({
                  id: String(c.id),
                  label: c.canonical_name,
                }))}
                allowAll
                allLabel="Sin país"
                loading={countries.isLoading}
                placeholder="Sin país"
              />
            </Field>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              Actual: {user.geo?.country_name ?? "—"}
            </p>
          </div>
          {GEO_ID_FIELDS.map((g) => (
            <div key={g.name}>
              <Field label={g.label} htmlFor={g.name}>
                <Input
                  id={g.name}
                  inputMode="numeric"
                  value={geoIds[g.name] ?? ""}
                  onChange={(e) =>
                    setGeoIds((s) => ({ ...s, [g.name]: e.target.value }))
                  }
                  placeholder="id"
                  className="font-mono text-xs"
                />
              </Field>
              <p
                className="mt-1 truncate text-xs text-muted-foreground"
                title={user.geo?.[g.display] ?? undefined}
              >
                Actual: {user.geo?.[g.display] ?? "—"}
              </p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Preferencias y rol">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Tipo de usuario">
            <FkSelect
              value={userType}
              onChange={setUserType}
              options={USER_TYPE_OPTIONS}
              placeholder="guest"
            />
          </Field>
          <Field label="Categoría de anfitrión" htmlFor="host_category">
            <FkSelect
              id="host_category"
              value={hostCat}
              onChange={(v) => {
                setHostCat(v);
                setCatError(null);
              }}
              options={hostCatOptions}
              allowAll
              allLabel="Sin categoría"
              loading={hostCategories.isLoading}
              placeholder="Sin categoría"
              valueLabel={user.host_category ?? undefined}
            />
            <FieldError message={catError} />
          </Field>
          <Field label="Idioma" htmlFor="preferred_language">
            <FkSelect
              id="preferred_language"
              value={prefLanguage}
              onChange={setPrefLanguage}
              options={(languages.data ?? []).map((l) => ({
                id: l.code,
                label: l.name,
              }))}
              allowAll
              allLabel="Sin idioma"
              loading={languages.isLoading}
              placeholder="Sin idioma"
              valueLabel={user.preferred_language ?? undefined}
            />
          </Field>
          <Field label="Moneda preferida" htmlFor="preferred_currency">
            <FkSelect
              id="preferred_currency"
              value={prefCurrency}
              onChange={setPrefCurrency}
              options={(currencies.data ?? []).map((c) => ({
                id: c.code,
                label: c.name,
              }))}
              allowAll
              allLabel="Sin moneda"
              loading={currencies.isLoading}
              placeholder="Sin moneda"
              valueLabel={user.preferred_currency ?? undefined}
            />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Capabilities">
            <div className="flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5">
              {capabilities.isLoading ? (
                <span className="text-xs text-muted-foreground">
                  Cargando…
                </span>
              ) : capOptions.length === 0 && orphanCaps.length === 0 ? (
                <span className="text-xs text-muted-foreground">
                  No hay capabilities activas en el catálogo.
                </span>
              ) : (
                <>
                  {capOptions.map((o) => {
                    const on = caps.includes(o.id);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        title={o.id}
                        onClick={() => toggleCap(o.id)}
                        className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Badge
                          variant={on ? "default" : "outline"}
                          className={on ? undefined : "opacity-60"}
                        >
                          {o.label}
                        </Badge>
                      </button>
                    );
                  })}
                  {orphanCaps.map((c) => (
                    <button
                      key={c}
                      type="button"
                      title={`${c} — inactiva o fuera del catálogo; click para quitar`}
                      onClick={() => toggleCap(c)}
                      className="rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Badge variant="secondary">{c}</Badge>
                    </button>
                  ))}
                </>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Click para asignar o quitar. El backend solo acepta codes activos
              del catálogo.
            </p>
          </Field>
          <FieldError message={capsError} />
        </div>
      </Panel>

      <Panel
        title="Flags"
        description="Las verificaciones marcadas como sensibles piden confirmación."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {NORMAL_FLAGS.map((f) => (
            <ToggleRow
              key={f.name}
              label={f.label}
              hint={f.hint}
              checked={flags[f.name]}
              onChange={(v) => setFlags((s) => ({ ...s, [f.name]: v }))}
            />
          ))}
          {SENSITIVE_FLAGS.map((f) => (
            <ToggleRow
              key={f.name}
              label={f.label}
              hint={f.hint}
              checked={flags[f.name]}
              onChange={(v) => requestSensitiveToggle(f.name, f.label, v)}
            />
          ))}
        </div>
      </Panel>

      <Panel title="Consentimientos">
        <InlineNotice tone="warning">
          Estas son declaraciones legales del usuario; edítalas solo para
          corrección de datos — el cambio queda auditado.
        </InlineNotice>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CONSENT_FLAGS.map((f) => (
            <ToggleRow
              key={f.name}
              label={f.label}
              hint={f.hint}
              checked={flags[f.name]}
              onChange={(v) => setFlags((s) => ({ ...s, [f.name]: v }))}
            />
          ))}
        </div>
      </Panel>

      <Panel title="Notas internas" description="Solo visibles para operadores.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ADMIN_FIELDS.map(renderScalar)}
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <InlineNotice>
          Solo se envían los campos modificados. La API nunca expone
          password_hash ni identidades de Google/Facebook.
        </InlineNotice>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={reset}
            disabled={!dirty || mutation.isPending}
          >
            <RotateCcw />
            Descartar cambios
          </Button>
          <Button type="submit" disabled={!dirty || mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar cambios
          </Button>
        </div>
      </div>

      {pendingFlag && (
        <ConfirmDialog
          title={`${pendingFlag.next ? "Activar" : "Desactivar"} “${pendingFlag.label}”`}
          description={`Estás a punto de ${
            pendingFlag.next ? "marcar" : "desmarcar"
          } “${pendingFlag.label}” para ${user.email}. Es un flag sensible: confirma que corresponde.`}
          confirmLabel="Confirmar"
          onConfirm={() => {
            setFlags((s) => ({ ...s, [pendingFlag.name]: pendingFlag.next }));
            setPendingFlag(null);
          }}
          onClose={() => setPendingFlag(null)}
        />
      )}
    </form>
  );
}
