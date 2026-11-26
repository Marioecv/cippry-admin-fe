"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, RotateCcw, Save, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TagsInput } from "@/components/ui/tags-input";
import { FkSelect } from "@/components/geo/fk-select";
import { Field } from "@/components/geo/section-ui";
import {
  ErrorPanel,
  FieldError,
  InlineNotice,
  Panel,
  SectionSpinner,
  ToggleRow,
} from "@/components/console/console-ui";
import { ApiError } from "@/lib/api";
import {
  ck,
  getServiceUserHostProfile,
  updateServiceUserHostProfile,
} from "@/lib/console";
import {
  useHostCategoryOptions,
  useLanguageOptions,
} from "@/lib/hooks";
import type {
  HostProfile,
  HostProfileLanguage,
  HostProfilePatch,
} from "@/lib/types";

// host_profiles es 1:1 LAZY con users: esta sección carga su propio endpoint
// y el PATCH es un upsert — si no hay fila, guardar la crea.

export function HostProfileSection({ userId }: { userId: string }) {
  const query = useQuery({
    queryKey: ck.serviceUserHostProfile(userId),
    queryFn: () => getServiceUserHostProfile(userId),
  });

  if (query.isLoading) return <SectionSpinner />;
  if (query.error) return <ErrorPanel error={query.error} />;

  const profile = query.data?.host_profile ?? null;
  return (
    <HostProfileForm
      // Remount cuando cambia la fila: el estado del form se recalcula.
      key={profile ? `${profile.id}:${profile.updated_at}` : "empty"}
      userId={userId}
      profile={profile}
      onSave={(patch) => updateServiceUserHostProfile(userId, patch)}
    />
  );
}

// --- Field descriptors -------------------------------------------------------

type ScalarKind = "text" | "textarea" | "time";

interface ScalarDesc {
  name: string;
  label: string;
  kind: ScalarKind;
  wide?: boolean;
}

const IDENTITY_FIELDS: ScalarDesc[] = [
  { name: "public_name", label: "Nombre público", kind: "text" },
  { name: "last_name", label: "Apellido", kind: "text" },
  { name: "pronouns", label: "Pronombres", kind: "text" },
  { name: "headline", label: "Titular", kind: "text" },
  { name: "profession", label: "Profesión", kind: "text" },
  { name: "about_me", label: "Sobre mí", kind: "textarea", wide: true },
];

const CONTACT_FIELDS: ScalarDesc[] = [
  { name: "response_time", label: "Tiempo de respuesta", kind: "text" },
  {
    name: "interaction_style",
    label: "Estilo de interacción",
    kind: "text",
  },
  {
    name: "communication_method",
    label: "Método de comunicación",
    kind: "text",
  },
  { name: "timezone", label: "Zona horaria", kind: "text" },
  {
    name: "contact_hours_start",
    label: "Contacto desde",
    kind: "time",
  },
  { name: "contact_hours_end", label: "Contacto hasta", kind: "time" },
  { name: "house_tips", label: "Tips de la casa", kind: "textarea", wide: true },
  { name: "expectations", label: "Expectativas", kind: "textarea", wide: true },
];

// `interests_other` se renderiza manualmente junto al select de categoría,
// pero debe estar aquí para entrar en scalarState/buildPatch.
const EXTRA_SCALARS: ScalarDesc[] = [
  { name: "interests_other", label: "Otros intereses", kind: "text" },
];

const ALL_SCALARS = [...IDENTITY_FIELDS, ...CONTACT_FIELDS, ...EXTRA_SCALARS];

const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

// --- State helpers -----------------------------------------------------------

function toInput(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function scalarState(p: HostProfile | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of ALL_SCALARS) {
    out[d.name] = toInput(p?.[d.name as keyof HostProfile]);
  }
  return out;
}

/** Normaliza el editor de idiomas: sin espacios, sin filas vacías. */
function normLanguages(rows: HostProfileLanguage[]): HostProfileLanguage[] {
  return rows
    .map((r) => ({
      code: r.code.trim(),
      level: r.level?.trim() || null,
      note: r.note?.trim() || null,
    }))
    .filter((r) => r.code !== "");
}

// El form es agnóstico al endpoint: `onSave` decide si el upsert va por
// /admin/users/<id>/host-profile (vista de usuario) o /admin/host-profiles
// (mantenedor). Ambos escriben la misma tabla y la invalidación cubre ambas
// query keys para que las dos vistas queden consistentes.
export function HostProfileForm({
  userId,
  profile,
  onSave,
}: {
  userId: string;
  profile: HostProfile | null;
  onSave: (patch: HostProfilePatch) => Promise<unknown>;
}) {
  const qc = useQueryClient();
  const languages = useLanguageOptions();
  const hostCategories = useHostCategoryOptions();

  const [scalars, setScalars] = useState(() => scalarState(profile));
  const [experienced, setExperienced] = useState(
    profile?.is_experienced_host ?? false
  );
  // El select guarda el `code`; el GET también expone host_category_name.
  const [hostCat, setHostCat] = useState(profile?.host_category ?? "");
  const [interests, setInterests] = useState<string[]>(
    profile?.interests ?? []
  );
  const [funFacts, setFunFacts] = useState<string[]>(
    profile?.fun_facts ?? []
  );
  const [langs, setLangs] = useState<HostProfileLanguage[]>(
    profile?.languages ?? []
  );
  const [catError, setCatError] = useState<string | null>(null);
  const lastPatch = useRef<HostProfilePatch | null>(null);

  const buildPatch = (): HostProfilePatch => {
    const patch: Record<string, unknown> = {};

    for (const d of ALL_SCALARS) {
      const raw = (scalars[d.name] ?? "").trim();
      const original = toInput(profile?.[d.name as keyof HostProfile]).trim();
      if (d.kind === "time" && raw !== "" && !TIME_RE.test(raw)) {
        throw new Error(`“${d.label}” debe tener formato HH:MM.`);
      }
      const next = raw === "" ? null : raw;
      if (next !== (original === "" ? null : original)) patch[d.name] = next;
    }

    if (experienced !== (profile?.is_experienced_host ?? false)) {
      patch.is_experienced_host = experienced;
    }

    const nextCat = hostCat === "" ? null : hostCat;
    if (nextCat !== (profile?.host_category ?? null)) {
      patch.host_category = nextCat;
    }

    if (arrayChanged(profile?.interests ?? [], interests)) {
      patch.interests = interests;
    }
    if (arrayChanged(profile?.fun_facts ?? [], funFacts)) {
      patch.fun_facts = funFacts;
    }

    const nextLangs = normLanguages(langs);
    const origLangs = normLanguages(profile?.languages ?? []);
    if (JSON.stringify(nextLangs) !== JSON.stringify(origLangs)) {
      // null explícito limpia la columna; ausente la deja intacta.
      patch.languages = nextLangs.length ? nextLangs : null;
    }

    return patch as HostProfilePatch;
  };

  const reset = () => {
    setScalars(scalarState(profile));
    setExperienced(profile?.is_experienced_host ?? false);
    setHostCat(profile?.host_category ?? "");
    setInterests(profile?.interests ?? []);
    setFunFacts(profile?.fun_facts ?? []);
    setLangs(profile?.languages ?? []);
    setCatError(null);
  };

  const dirty = useMemo(() => {
    try {
      return Object.keys(buildPatch()).length > 0;
    } catch {
      return true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scalars, experienced, hostCat, interests, funFacts, langs, profile]);

  const mutation = useMutation({
    mutationFn: async () => {
      const patch = buildPatch();
      if (Object.keys(patch).length === 0) {
        throw new Error("No hay cambios para guardar.");
      }
      lastPatch.current = patch;
      return onSave(patch);
    },
    onSuccess: () => {
      toast.success(
        profile ? "Perfil de host actualizado." : "Perfil de host creado."
      );
      setCatError(null);
      qc.invalidateQueries({
        queryKey: ["service-user-host-profile", userId],
      });
      qc.invalidateQueries({ queryKey: ["host-profile", userId] });
      qc.invalidateQueries({ queryKey: ["host-profiles"] });
      // host_category alimenta el name que expone el detalle del usuario.
      qc.invalidateQueries({ queryKey: ["service-user", userId] });
      qc.invalidateQueries({ queryKey: ["service-users"] });
    },
    onError: (err) => {
      // Expected 400: {"error": "host_category inválida", valid: [...]}
      if (
        err instanceof ApiError &&
        err.kind === "validation" &&
        lastPatch.current &&
        "host_category" in lastPatch.current
      ) {
        // El 400 puede traer `valid: string[]` con los codes aceptados.
        const valid = (err.body as { valid?: unknown })?.valid;
        const suffix = Array.isArray(valid)
          ? ` Válidas: ${valid.join(", ")}.`
          : "";
        setCatError(`${err.message}${suffix}`);
      }
      toast.error(
        err instanceof Error ? err.message : "No se pudo guardar el perfil."
      );
    },
  });

  const renderScalar = (d: ScalarDesc) => (
    <div key={d.name} className={d.wide ? "sm:col-span-2" : undefined}>
      <Field label={d.label} htmlFor={`hp_${d.name}`}>
        {d.kind === "textarea" ? (
          <Textarea
            id={`hp_${d.name}`}
            value={scalars[d.name] ?? ""}
            onChange={(e) =>
              setScalars((s) => ({ ...s, [d.name]: e.target.value }))
            }
          />
        ) : (
          <Input
            id={`hp_${d.name}`}
            type={d.kind === "time" ? "time" : "text"}
            value={scalars[d.name] ?? ""}
            onChange={(e) =>
              setScalars((s) => ({ ...s, [d.name]: e.target.value }))
            }
          />
        )}
      </Field>
    </div>
  );

  const setLang = (i: number, key: keyof HostProfileLanguage, v: string) =>
    setLangs((ls) =>
      ls.map((r, j) => (j === i ? { ...r, [key]: v } : r))
    );

  const languageOptions = (languages.data ?? []).map((l) => ({
    id: l.code,
    label: l.name,
  }));

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      {!profile && (
        <InlineNotice>
          Este usuario aún no tiene perfil de host (la tabla es lazy): al
          guardar se crea la fila via upsert.
        </InlineNotice>
      )}

      <Panel title="Perfil de anfitrión" description="Identidad pública.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {IDENTITY_FIELDS.map(renderScalar)}
          <div className="sm:col-span-2">
            <ToggleRow
              label="Anfitrión experimentado"
              hint="Marca al usuario como host con experiencia previa."
              checked={experienced}
              onChange={setExperienced}
            />
          </div>
        </div>
      </Panel>

      <Panel
        title="Contacto y estilo"
        description="Horarios en formato HH:MM; vacío limpia el campo."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CONTACT_FIELDS.map(renderScalar)}
        </div>
      </Panel>

      <Panel title="Intereses, idiomas y badge">
        <div className="grid grid-cols-1 gap-3">
          <Field label="Intereses">
            <TagsInput
              value={interests}
              onChange={setInterests}
              placeholder="Añade un interés y pulsa Enter"
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Otros intereses" htmlFor="hp_interests_other">
              <Input
                id="hp_interests_other"
                value={scalars.interests_other ?? ""}
                onChange={(e) =>
                  setScalars((s) => ({
                    ...s,
                    interests_other: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Categoría host (badge)" htmlFor="hp_host_category">
              <FkSelect
                id="hp_host_category"
                value={hostCat}
                onChange={(v) => {
                  setHostCat(v);
                  setCatError(null);
                }}
                options={(hostCategories.data ?? []).map((c) => ({
                  id: c.code,
                  label: c.name,
                }))}
                allowAll
                allLabel="Sin categoría"
                loading={hostCategories.isLoading}
                placeholder="Sin categoría"
                valueLabel={
                  profile?.host_category_name ??
                  profile?.host_category ??
                  undefined
                }
              />
              <FieldError message={catError} />
            </Field>
          </div>
          <Field label="Fun facts">
            <TagsInput
              value={funFacts}
              onChange={setFunFacts}
              placeholder="Añade un fun fact y pulsa Enter"
            />
          </Field>
          <Field label="Idiomas del host">
            <div className="space-y-2">
              {langs.map((r, i) => (
                <div
                  key={i}
                  className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[1fr_9rem_1fr_auto]"
                >
                  <FkSelect
                    value={r.code}
                    onChange={(v) => setLang(i, "code", v)}
                    options={languageOptions}
                    loading={languages.isLoading}
                    placeholder="Idioma"
                    valueLabel={r.code || undefined}
                  />
                  <Input
                    value={r.level ?? ""}
                    onChange={(e) => setLang(i, "level", e.target.value)}
                    placeholder="Nivel (ej: nativo)"
                  />
                  <Input
                    value={r.note ?? ""}
                    onChange={(e) => setLang(i, "note", e.target.value)}
                    placeholder="Nota"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setLangs((ls) => ls.filter((_, j) => j !== i))
                    }
                    aria-label="Quitar idioma"
                  >
                    <X />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setLangs((ls) => [
                    ...ls,
                    { code: "", level: null, note: null },
                  ])
                }
              >
                <Plus />
                Agregar idioma
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Quitar todas las filas limpia la columna (se envía null).
            </p>
          </Field>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <InlineNotice>
          Upsert en host_profiles: solo se envían los campos modificados.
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
            Guardar perfil
          </Button>
        </div>
      </div>
    </form>
  );
}

function arrayChanged(a: string[], b: string[]): boolean {
  return a.length !== b.length || a.some((v, i) => v !== b[i]);
}
