"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { TagsInput } from "@/components/ui/tags-input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FkSelect } from "@/components/geo/fk-select";
import { Field, PageHeader, StateRow } from "@/components/geo/section-ui";
import {
  ConfirmDialog,
  FieldError,
  ForbiddenPanel,
  InlineNotice,
} from "@/components/console/console-ui";
import {
  deleteGeoStructure,
  deleteGeoStructureI18n,
  listGeoStructures,
  qk,
  updateGeoStructure,
  upsertGeoStructure,
  upsertGeoStructureI18n,
} from "@/lib/geo";
import { useAuth } from "@/lib/auth";
import { useCountryOptions } from "@/lib/hooks";
import { diffPatch } from "@/lib/form";
import { cn } from "@/lib/utils";
import type {
  GeoStructure,
  GeoStructureI18n,
  GeoStructurePayload,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Form state: the structure only carries the 6 structural flags. Labels,
// aliases and llm_description live in the i18n rows (Idiomas tab).
// ---------------------------------------------------------------------------
interface StructureForm {
  admin_area_1_required: boolean;
  admin_area_2_enabled: boolean;
  admin_area_2_required: boolean;
  municipality_required: boolean;
  place_enabled: boolean;
  place_required: boolean;
}

const EMPTY_FORM: StructureForm = {
  admin_area_1_required: true,
  admin_area_2_enabled: false,
  admin_area_2_required: false,
  municipality_required: true,
  place_enabled: true,
  place_required: false,
};

function formFromStructure(s: GeoStructure): StructureForm {
  return {
    admin_area_1_required: s.admin_area_1_required,
    admin_area_2_enabled: s.admin_area_2_enabled,
    admin_area_2_required: s.admin_area_2_required,
    municipality_required: s.municipality_required,
    place_enabled: s.place_enabled,
    place_required: s.place_required,
  };
}

/** Enforces the server rule: a disabled level cannot be required. */
function toPayload(f: StructureForm): GeoStructurePayload {
  return {
    admin_area_1_required: f.admin_area_1_required,
    admin_area_2_enabled: f.admin_area_2_enabled,
    admin_area_2_required: f.admin_area_2_enabled && f.admin_area_2_required,
    municipality_required: f.municipality_required,
    place_enabled: f.place_enabled,
    place_required: f.place_enabled && f.place_required,
  };
}

/** The backend normalizes to ISO 639-1; do it client-side so the UI agrees. */
function normalizeLanguage(v: string): string | null {
  const code = v.trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  return /^[a-z]{2}$/.test(code) ? code : null;
}

export default function GeoStructuresPage() {
  const { isReady, isSuperuser } = useAuth();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<GeoStructure | null>(null);

  const query = useQuery({
    queryKey: qk.geoStructures,
    queryFn: listGeoStructures,
    enabled: isSuperuser,
  });
  const rows = query.data ?? [];
  // Look the row up by id (not the captured object) so the open dialog sees
  // fresh data (e.g. a new translation) after each invalidation.
  const editing = editingId
    ? (rows.find((r) => String(r.country_id) === editingId) ?? null)
    : null;

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Estructuras geográficas"
          description="Niveles administrativos y labels por país."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Estructuras geográficas"
        description="Qué niveles administrativos existen en cada país y cómo se llaman; define el tool schema que ve el LLM."
        onNew={() => setCreating(true)}
        newLabel="Nueva estructura"
      />

      <div className="mb-4">
        <InlineNotice>
          Los cambios no son inmediatos en las respuestas del LLM: pueden tardar
          hasta ~5 minutos (micro-caché por worker del backend de chat) o 24 h
          (TTL en Redis).
        </InlineNotice>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>País</TableHead>
              <TableHead>Niveles</TableHead>
              <TableHead>Idiomas</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={4}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((s) => (
              <TableRow key={s.country_id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{s.iso_code_2 ?? "??"}</Badge>
                    <div>
                      <p className="font-medium">
                        {s.country_name ?? `País ${s.country_id}`}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        id {s.country_id}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <LevelBadges s={s} />
                </TableCell>
                <TableCell>
                  <LanguageBadges i18n={s.i18n} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditingId(String(s.country_id))}
                    aria-label="Editar"
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleting(s)}
                    aria-label="Eliminar"
                  >
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {creating && (
        <StructureDialog
          mode="create"
          existing={rows}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <StructureDialog
          mode="edit"
          structure={editing}
          onClose={() => setEditingId(null)}
        />
      )}
      {deleting && (
        <DeleteStructureDialog
          structure={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table cell helpers
// ---------------------------------------------------------------------------
function LevelBadges({ s }: { s: GeoStructure }) {
  // Labels live only in i18n rows now; prefer Spanish, else any language.
  const t = s.i18n?.find((x) => x.language === "es") ?? s.i18n?.[0];
  const items: { name: string; required: boolean }[] = [
    { name: t?.admin_area_1_label ?? "Área 1", required: s.admin_area_1_required },
  ];
  if (s.admin_area_2_enabled) {
    items.push({
      name: t?.admin_area_2_label ?? "Área 2",
      required: s.admin_area_2_required,
    });
  }
  items.push({
    name: t?.municipality_label ?? "Municipio",
    required: s.municipality_required,
  });
  if (s.place_enabled) {
    items.push({
      name: t?.place_label ?? "Lugar",
      required: s.place_required,
    });
  }
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((l, i) => (
        <Badge key={`${l.name}-${i}`} variant="secondary">
          {l.name}
          {l.required && <span className="text-destructive">*</span>}
        </Badge>
      ))}
    </div>
  );
}

function LanguageBadges({ i18n }: { i18n: GeoStructureI18n[] }) {
  if (!i18n?.length) {
    return (
      <Badge
        variant="outline"
        className="border-amber-300 text-amber-700 dark:border-amber-800 dark:text-amber-300"
        title="Sin etiquetas i18n: el país no aparece en la extracción"
      >
        sin etiquetas
      </Badge>
    );
  }
  return (
    <div className="flex flex-wrap gap-1">
      {i18n.map((t) => (
        <Badge key={t.language} variant="muted">
          {t.language}
        </Badge>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small form helpers
// ---------------------------------------------------------------------------
function FlagRow({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex h-9 items-center justify-between gap-3">
      <span
        className={cn("text-sm", disabled && "text-muted-foreground")}
      >
        {label}
      </span>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-label={label}
      />
    </div>
  );
}

function LevelSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-md border p-3 sm:col-span-2">
      <p className="text-sm font-medium">
        {title}
        {hint && (
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Create / edit structure dialog (PUT upsert for create, PATCH diff for edit)
// ---------------------------------------------------------------------------
function StructureDialog({
  mode,
  structure,
  existing,
  onClose,
}: {
  mode: "create" | "edit";
  structure?: GeoStructure;
  existing?: GeoStructure[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const countries = useCountryOptions();
  const [countryId, setCountryId] = useState("");
  const [form, setForm] = useState<StructureForm>(() =>
    structure ? formFromStructure(structure) : EMPTY_FORM
  );
  const [tab, setTab] = useState<"estructura" | "idiomas">("estructura");
  const [i18nCreating, setI18nCreating] = useState(false);
  const [i18nEditing, setI18nEditing] = useState<GeoStructureI18n | null>(null);
  const [i18nDeleting, setI18nDeleting] = useState<GeoStructureI18n | null>(
    null
  );
  const [localError, setLocalError] = useState<string | null>(null);
  // After a successful create, keep the dialog open to offer the guided
  // "add the first language" step instead of closing right away.
  const [created, setCreated] = useState<GeoStructure | null>(null);

  const patch = (p: Partial<StructureForm>) =>
    setForm((f) => ({ ...f, ...p }));

  const taken = new Set((existing ?? []).map((s) => String(s.country_id)));
  const countryOptions = (countries.data ?? [])
    .filter((c) => !taken.has(String(c.id)))
    .map((c) => ({ id: String(c.id), label: c.canonical_name }));

  // Row whose flags gate the i18n form (the row being edited, or the one
  // just created in this dialog).
  const flagSource = structure ?? created;

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = toPayload(form);
      if (mode === "create") {
        if (!countryId) throw new Error("Selecciona un país.");
        return upsertGeoStructure(countryId, payload);
      }
      const diff = diffPatch(toPayload(formFromStructure(structure!)), payload);
      if (Object.keys(diff).length === 0) return null;
      return updateGeoStructure(String(structure!.country_id), diff);
    },
    onSuccess: (res) => {
      if (res === null) {
        toast.info("No hay cambios que guardar.");
        onClose();
        return;
      }
      // e.g. "Sin etiquetas i18n…" when the upsert has no translations yet.
      res.warnings?.forEach((w) => toast.warning(w));
      toast.success(
        mode === "create" ? "Estructura creada." : "Estructura actualizada."
      );
      qc.invalidateQueries({ queryKey: qk.geoStructures });
      if (mode === "create") setCreated(res);
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "Error al guardar."
      ),
  });

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "create"
                ? "Nueva estructura"
                : `Estructura de ${structure!.country_name ?? structure!.iso_code_2 ?? structure!.country_id}`}
            </DialogTitle>
            <DialogDescription>
              Qué niveles administrativos existen y si son obligatorios. Las
              etiquetas, aliases y la descripción del LLM se definen por
              idioma en la pestaña Idiomas. Un nivel deshabilitado no puede
              ser obligatorio.
            </DialogDescription>
          </DialogHeader>

          {mode === "edit" && (
            <div className="flex gap-1 rounded-md border bg-muted/40 p-1">
              {(["estructura", "idiomas"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={cn(
                    "flex-1 rounded px-3 py-1.5 text-sm font-medium transition-colors",
                    tab === t
                      ? "bg-background shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t === "estructura" ? "Estructura" : "Idiomas"}
                </button>
              ))}
            </div>
          )}

          {created ? (
            // Guided flow after create: offer to add the first translation.
            <div className="space-y-3">
              <InlineNotice tone="warning">
                Estructura creada sin etiquetas i18n: el país no aparece en la
                extracción hasta que agregues al menos un idioma.
              </InlineNotice>
              <DialogFooter>
                <Button variant="outline" onClick={onClose}>
                  Cerrar
                </Button>
                <Button onClick={() => setI18nCreating(true)}>
                  <Plus />
                  Agregar idioma (es)
                </Button>
              </DialogFooter>
            </div>
          ) : tab === "estructura" ? (
            <form
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                setLocalError(null);
                mutation.mutate();
              }}
            >
              {mode === "create" && (
                <div className="sm:col-span-2">
                  <Field label="País *">
                    <FkSelect
                      value={countryId}
                      onChange={setCountryId}
                      options={countryOptions}
                      loading={countries.isLoading}
                      placeholder="País sin estructura…"
                    />
                  </Field>
                </div>
              )}

              <LevelSection title="Admin area 1" hint="siempre habilitado">
                <FlagRow
                  label="Obligatorio"
                  checked={form.admin_area_1_required}
                  onChange={(v) => patch({ admin_area_1_required: v })}
                />
              </LevelSection>

              <LevelSection title="Admin area 2">
                <FlagRow
                  label="Nivel habilitado"
                  checked={form.admin_area_2_enabled}
                  onChange={(v) =>
                    patch(
                      v
                        ? { admin_area_2_enabled: true }
                        : {
                            admin_area_2_enabled: false,
                            admin_area_2_required: false,
                          }
                    )
                  }
                />
                <FlagRow
                  label="Obligatorio"
                  checked={form.admin_area_2_required}
                  onChange={(v) => patch({ admin_area_2_required: v })}
                  disabled={!form.admin_area_2_enabled}
                />
              </LevelSection>

              <LevelSection title="Municipality" hint="siempre habilitado">
                <FlagRow
                  label="Obligatorio"
                  checked={form.municipality_required}
                  onChange={(v) => patch({ municipality_required: v })}
                />
              </LevelSection>

              <LevelSection title="Place">
                <FlagRow
                  label="Nivel habilitado"
                  checked={form.place_enabled}
                  onChange={(v) =>
                    patch(
                      v
                        ? { place_enabled: true }
                        : { place_enabled: false, place_required: false }
                    )
                  }
                />
                <FlagRow
                  label="Obligatorio"
                  checked={form.place_required}
                  onChange={(v) => patch({ place_required: v })}
                  disabled={!form.place_enabled}
                />
              </LevelSection>

              <div className="sm:col-span-2">
                <FieldError message={localError} />
              </div>
              <DialogFooter className="sm:col-span-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={mutation.isPending}>
                  {mutation.isPending && <Loader2 className="animate-spin" />}
                  Guardar
                </Button>
              </DialogFooter>
            </form>
          ) : (
            structure && (
              <I18nPanel
                structure={structure}
                onNew={() => setI18nCreating(true)}
                onEdit={setI18nEditing}
                onDelete={setI18nDeleting}
              />
            )
          )}
        </DialogContent>
      </Dialog>

      {flagSource && (i18nCreating || i18nEditing) && (
        <I18nDialog
          countryId={String(flagSource.country_id)}
          structure={flagSource}
          entry={i18nEditing}
          defaultLanguage="es"
          onClose={() => {
            setI18nCreating(false);
            setI18nEditing(null);
          }}
        />
      )}
      {flagSource && i18nDeleting && (
        <DeleteI18nDialog
          countryId={String(flagSource.country_id)}
          entry={i18nDeleting}
          onClose={() => setI18nDeleting(null)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Translations panel + upsert / delete dialogs
// ---------------------------------------------------------------------------
function I18nPanel({
  structure,
  onNew,
  onEdit,
  onDelete,
}: {
  structure: GeoStructure;
  onNew: () => void;
  onEdit: (t: GeoStructureI18n) => void;
  onDelete: (t: GeoStructureI18n) => void;
}) {
  const items = structure.i18n ?? [];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Labels, aliases y descripción del LLM por idioma. Solo se publican
          los de niveles habilitados en la estructura.
        </p>
        <Button type="button" size="sm" variant="outline" onClick={onNew}>
          <Plus />
          Agregar
        </Button>
      </div>
      {items.length === 0 ? (
        <InlineNotice tone="warning">
          Sin etiquetas i18n: el país no aparece en la extracción. Agrega al
          menos un idioma.
        </InlineNotice>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Idioma</TableHead>
                <TableHead>Labels</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((t) => (
                <TableRow key={t.language}>
                  <TableCell>
                    <Badge variant="secondary">{t.language}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {[
                      t.admin_area_1_label,
                      t.admin_area_2_label,
                      t.municipality_label,
                      t.place_label,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onEdit(t)}
                      aria-label="Editar idioma"
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onDelete(t)}
                      aria-label="Eliminar idioma"
                    >
                      <Trash2 />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

// Form state: labels stay as strings ("" maps to null on submit); aliases
// are string[] edited via TagsInput chips.
interface I18nForm {
  language: string;
  admin_area_1_label: string;
  admin_area_1_aliases: string[];
  admin_area_2_label: string;
  admin_area_2_aliases: string[];
  municipality_label: string;
  municipality_aliases: string[];
  place_label: string;
  place_aliases: string[];
  llm_description: string;
}

function i18nFormFromEntry(
  entry: GeoStructureI18n | null,
  defaultLanguage?: string
): I18nForm {
  return {
    language: entry?.language ?? defaultLanguage ?? "",
    admin_area_1_label: entry?.admin_area_1_label ?? "",
    admin_area_1_aliases: entry?.admin_area_1_aliases ?? [],
    admin_area_2_label: entry?.admin_area_2_label ?? "",
    admin_area_2_aliases: entry?.admin_area_2_aliases ?? [],
    municipality_label: entry?.municipality_label ?? "",
    municipality_aliases: entry?.municipality_aliases ?? [],
    place_label: entry?.place_label ?? "",
    place_aliases: entry?.place_aliases ?? [],
    llm_description: entry?.llm_description ?? "",
  };
}

function I18nDialog({
  countryId,
  structure,
  entry,
  defaultLanguage,
  onClose,
}: {
  countryId: string;
  structure: GeoStructure;
  entry: GeoStructureI18n | null;
  defaultLanguage?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const editing = Boolean(entry);
  const [form, setForm] = useState<I18nForm>(() =>
    i18nFormFromEntry(entry, defaultLanguage)
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const patch = (p: Partial<I18nForm>) => setForm((f) => ({ ...f, ...p }));

  const mutation = useMutation({
    mutationFn: async () => {
      const lang = normalizeLanguage(form.language);
      if (!lang)
        throw new Error(
          "Idioma inválido: usa un código ISO 639-1 de 2 letras (es, en, pt…)."
        );
      if (!form.admin_area_1_label.trim())
        throw new Error("El label de Admin area 1 es obligatorio.");
      if (!form.municipality_label.trim())
        throw new Error("El label de Municipality es obligatorio.");
      return upsertGeoStructureI18n(countryId, {
        language: lang,
        admin_area_1_label: form.admin_area_1_label.trim() || null,
        admin_area_1_aliases: form.admin_area_1_aliases,
        admin_area_2_label: structure.admin_area_2_enabled
          ? form.admin_area_2_label.trim() || null
          : null,
        admin_area_2_aliases: structure.admin_area_2_enabled
          ? form.admin_area_2_aliases
          : [],
        municipality_label: form.municipality_label.trim() || null,
        municipality_aliases: form.municipality_aliases,
        place_label: structure.place_enabled
          ? form.place_label.trim() || null
          : null,
        place_aliases: structure.place_enabled ? form.place_aliases : [],
        llm_description: form.llm_description.trim() || null,
      });
    },
    onSuccess: (res) => {
      toast.success(`Idioma "${res.language}" guardado.`);
      qc.invalidateQueries({ queryKey: qk.geoStructures });
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "Error al guardar el idioma."
      ),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editing ? `Idioma ${entry!.language}` : "Agregar idioma"}
          </DialogTitle>
          <DialogDescription>
            El código se normaliza a ISO 639-1 de 2 letras (es-CL → es). Los
            aliases son nombres alternativos del nivel en este idioma.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setLocalError(null);
            mutation.mutate();
          }}
        >
          <Field label="Idioma *" htmlFor="i18n-lang">
            <Input
              id="i18n-lang"
              value={form.language}
              onChange={(e) => patch({ language: e.target.value })}
              placeholder="es"
              className="font-mono"
              disabled={editing}
            />
          </Field>
          <div />

          <LevelSection title="Admin area 1">
            <Field label="Label *" htmlFor="i18n-aa1">
              <Input
                id="i18n-aa1"
                value={form.admin_area_1_label}
                onChange={(e) =>
                  patch({ admin_area_1_label: e.target.value })
                }
                placeholder="Región"
              />
            </Field>
            <Field label="Aliases">
              <TagsInput
                value={form.admin_area_1_aliases}
                onChange={(v) => patch({ admin_area_1_aliases: v })}
              />
            </Field>
          </LevelSection>

          {structure.admin_area_2_enabled && (
            <LevelSection title="Admin area 2">
              <Field label="Label" htmlFor="i18n-aa2">
                <Input
                  id="i18n-aa2"
                  value={form.admin_area_2_label}
                  onChange={(e) =>
                    patch({ admin_area_2_label: e.target.value })
                  }
                  placeholder="Provincia"
                />
              </Field>
              <Field label="Aliases">
                <TagsInput
                  value={form.admin_area_2_aliases}
                  onChange={(v) => patch({ admin_area_2_aliases: v })}
                />
              </Field>
            </LevelSection>
          )}

          <LevelSection title="Municipality">
            <Field label="Label *" htmlFor="i18n-mun">
              <Input
                id="i18n-mun"
                value={form.municipality_label}
                onChange={(e) =>
                  patch({ municipality_label: e.target.value })
                }
                placeholder="Comuna"
              />
            </Field>
            <Field label="Aliases">
              <TagsInput
                value={form.municipality_aliases}
                onChange={(v) => patch({ municipality_aliases: v })}
              />
            </Field>
          </LevelSection>

          {structure.place_enabled && (
            <LevelSection title="Place">
              <Field label="Label" htmlFor="i18n-place">
                <Input
                  id="i18n-place"
                  value={form.place_label}
                  onChange={(e) => patch({ place_label: e.target.value })}
                  placeholder="Localidad"
                />
              </Field>
              <Field label="Aliases">
                <TagsInput
                  value={form.place_aliases}
                  onChange={(v) => patch({ place_aliases: v })}
                />
              </Field>
            </LevelSection>
          )}

          <div className="sm:col-span-2">
            <Field
              label="Descripción para el LLM"
              htmlFor="i18n-description"
            >
              <Textarea
                id="i18n-description"
                value={form.llm_description}
                onChange={(e) =>
                  patch({ llm_description: e.target.value })
                }
                placeholder="Nota libre que el LLM verá junto al schema…"
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <FieldError message={localError} />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Delete confirmations
// ---------------------------------------------------------------------------
function DeleteStructureDialog({
  structure,
  onClose,
}: {
  structure: GeoStructure;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [localError, setLocalError] = useState<string | null>(null);
  const name =
    structure.country_name ??
    structure.iso_code_2 ??
    `país ${structure.country_id}`;

  const mutation = useMutation({
    mutationFn: () => deleteGeoStructure(String(structure.country_id)),
    onSuccess: () => {
      toast.success(`Estructura de ${name} eliminada.`);
      qc.invalidateQueries({ queryKey: qk.geoStructures });
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo eliminar."
      ),
  });

  return (
    <ConfirmDialog
      title="Eliminar estructura"
      description={
        <>
          Se eliminará la estructura de <strong>{name}</strong> y sus{" "}
          {structure.i18n?.length ?? 0} traducción(es). El backend de chat
          dejará de conocer los niveles administrativos de este país.
        </>
      }
      confirmLabel="Eliminar"
      destructive
      pending={mutation.isPending}
      onConfirm={() => {
        setLocalError(null);
        mutation.mutate();
      }}
      onClose={onClose}
    >
      <FieldError message={localError} />
    </ConfirmDialog>
  );
}

function DeleteI18nDialog({
  countryId,
  entry,
  onClose,
}: {
  countryId: string;
  entry: GeoStructureI18n;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => deleteGeoStructureI18n(countryId, entry.language),
    onSuccess: () => {
      toast.success(`Traducción "${entry.language}" eliminada.`);
      qc.invalidateQueries({ queryKey: qk.geoStructures });
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo eliminar."
      ),
  });

  return (
    <ConfirmDialog
      title="Eliminar traducción"
      description={`Se eliminará la traducción "${entry.language}".`}
      confirmLabel="Eliminar"
      destructive
      pending={mutation.isPending}
      onConfirm={() => {
        setLocalError(null);
        mutation.mutate();
      }}
      onClose={onClose}
    >
      <FieldError message={localError} />
    </ConfirmDialog>
  );
}
