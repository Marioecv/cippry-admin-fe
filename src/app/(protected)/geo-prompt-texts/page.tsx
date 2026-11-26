"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FkSelect } from "@/components/geo/fk-select";
import { Field, PageHeader } from "@/components/geo/section-ui";
import {
  ConfirmDialog,
  FieldError,
  ForbiddenPanel,
  InlineNotice,
  SectionSpinner,
} from "@/components/console/console-ui";
import {
  deletePromptText,
  listPromptTexts,
  listPromptTextKeys,
  qk,
  upsertPromptTexts,
} from "@/lib/geo";
import { useLanguageOptions } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/** The backend normalizes to ISO 639-1; do it client-side so the UI agrees. */
function normalizeLanguage(v: string): string | null {
  const code = v.trim().toLowerCase().replace(/_/g, "-").split("-")[0];
  return /^[a-z]{2}$/.test(code) ? code : null;
}

/** Placeholder tokens like `{label}` / `{country}` filled in by the backend. */
function extractPlaceholders(s: string): string[] {
  return Array.from(new Set(s.match(/\{[a-zA-Z_]+\}/g) ?? []));
}

// Long blocks get a <textarea>; short connectors a one-line <input>.
const LONG_KEYS = new Set(["common_rules", "prompt_header", "prompt_footer"]);
function isLongKey(key: string): boolean {
  return LONG_KEYS.has(key) || key.includes(".");
}

/** Invalidate every cached language list of prompt texts. */
function useInvalidatePromptTexts() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["geo-prompt-texts"] });
}

export default function GeoPromptTextsPage() {
  const { isReady, isSuperuser } = useAuth();
  const [language, setLanguage] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // Bodies copied via "Copiar desde": used as the baseline so verbatim copies
  // are never persisted (that would freeze the fallback mechanism).
  const [copiedFrom, setCopiedFrom] = useState<Record<string, string>>({});
  const [restoring, setRestoring] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const invalidate = useInvalidatePromptTexts();

  const lang = normalizeLanguage(language) ?? "";

  // Language picker options come from the `languages` catalog table; codes
  // are BCP-47-ish ("es-CL") but prompt texts are keyed by ISO 639-1, so the
  // list is normalized + deduped to the 2-letter base.
  const langCatalog = useLanguageOptions(isSuperuser);
  const langOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const l of langCatalog.data ?? []) {
      const code = normalizeLanguage(l.code);
      if (code && !seen.has(code)) seen.set(code, `${code} — ${l.name}`);
    }
    return [...seen.entries()].map(([id, label]) => ({ id, label }));
  }, [langCatalog.data]);

  const keysQuery = useQuery({
    queryKey: qk.promptTextKeys,
    queryFn: listPromptTextKeys,
    enabled: isSuperuser,
    staleTime: 5 * 60_000,
  });
  // Unfiltered list only to discover which languages already have overrides.
  const allQuery = useQuery({
    queryKey: qk.promptTexts(),
    queryFn: () => listPromptTexts(),
    enabled: isSuperuser,
  });
  const langQuery = useQuery({
    queryKey: qk.promptTexts(lang),
    queryFn: () => listPromptTexts(lang),
    enabled: isSuperuser && lang !== "",
  });

  const languages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of allQuery.data ?? []) {
      counts.set(t.language, (counts.get(t.language) ?? 0) + 1);
    }
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [allQuery.data]);

  // key -> body of the overrides that exist for the selected language.
  const overrides = useMemo(
    () =>
      Object.fromEntries(
        (langQuery.data ?? []).map((t) => [t.key, t.body])
      ) as Record<string, string>,
    [langQuery.data]
  );

  // Order the catalog into [section, fullKey[]] blocks. `sections` leaves may
  // arrive as bare leaves ("admin_area_1") or full keys; keys not covered by
  // any section (plus stale overrides outside the catalog) land in "Otros".
  const sections = useMemo(() => {
    const catalog = new Set(keysQuery.data?.keys ?? []);
    const rendered = new Set<string>();
    const blocks = Object.entries(keysQuery.data?.sections ?? {}).map(
      ([section, leaves]) => {
        const fullKeys = leaves
          .map((leaf) => (catalog.has(leaf) ? leaf : `${section}.${leaf}`))
          .filter((k) => !rendered.has(k) && rendered.add(k));
        return { section, fullKeys };
      }
    );
    const leftovers = new Set(
      [...catalog, ...Object.keys(overrides)].filter((k) => !rendered.has(k))
    );
    if (leftovers.size) {
      blocks.push({ section: "otros", fullKeys: [...leftovers] });
    }
    return blocks;
  }, [keysQuery.data, overrides]);

  const pickLanguage = (v: string) => {
    setLanguage(v);
    setDrafts({});
    setCopiedFrom({});
    setLocalError(null);
  };

  const copyFrom = (sourceLang: string) => {
    const copied = Object.fromEntries(
      (allQuery.data ?? [])
        .filter((t) => t.language === sourceLang)
        .map((t) => [t.key, t.body])
    );
    if (!Object.keys(copied).length) return;
    setCopiedFrom(copied);
    // User-edited drafts win over the copied bootstrap values.
    setDrafts((d) => ({ ...copied, ...d }));
    toast.info(
      `Copiadas ${Object.keys(copied).length} entradas de "${sourceLang}" como borrador. Solo se guardará lo que edites.`
    );
  };

  const saveMut = useMutation({
    mutationFn: async () => {
      if (!lang) throw new Error("Indica un idioma válido (ISO 639-1).");
      const texts: Record<string, string> = {};
      const dropped: string[] = [];
      for (const [key, body] of Object.entries(drafts)) {
        if (!body.trim()) continue; // empty bodies are rejected by the API
        const base = copiedFrom[key] ?? overrides[key];
        if (base !== undefined && body === base) continue; // not really edited
        if (base !== undefined) {
          const missing = extractPlaceholders(base).filter(
            (p) => !body.includes(p)
          );
          if (missing.length) dropped.push(`${key} (${missing.join(", ")})`);
        }
        texts[key] = body;
      }
      if (dropped.length) {
        toast.warning(
          `Se eliminaron placeholders en: ${dropped.join("; ")}. El prompt saldrá con el texto literal.`
        );
      }
      if (!Object.keys(texts).length) return 0;
      await upsertPromptTexts(lang, texts);
      return Object.keys(texts).length;
    },
    onSuccess: (n) => {
      if (n === 0) {
        toast.info("No hay cambios que guardar.");
        return;
      }
      toast.success(`${n} texto(s) guardados en "${lang}".`);
      setDrafts({});
      setCopiedFrom({});
      invalidate();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "Error al guardar."
      ),
  });

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Textos del prompt"
          description="Overrides por idioma del prompt de extracción geográfica."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Textos del prompt"
        description="Overrides por idioma del prompt de extracción geográfica. Una key sin fila usa el default del repo (es); borrar la fila revierte al default."
      />

      <div className="mb-4 space-y-2">
        <InlineNotice>
          Los cambios tardan hasta ~5 minutos en reflejarse en el chat (caché
          de los workers), o hasta 24 h en el peor caso (Redis).
        </InlineNotice>
        <InlineNotice tone="warning">
          Los bodies pueden contener placeholders <code>{"{...}"}</code> que el
          backend rellena en ejecución: no los borres o el prompt saldrá con el
          texto literal.
        </InlineNotice>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <Field label="Idioma" htmlFor="pt-lang">
          <FkSelect
            id="pt-lang"
            value={lang}
            onChange={pickLanguage}
            options={langOptions}
            placeholder="Idioma…"
            loading={langCatalog.isLoading}
            valueLabel={lang}
            className="w-48"
          />
        </Field>
        <Field label="Copiar desde">
          <FkSelect
            value=""
            onChange={copyFrom}
            options={languages
              .filter(([l]) => l !== lang)
              .map(([l]) => ({ id: l, label: l }))}
            placeholder="Idioma con overrides…"
            disabled={!lang}
            className="w-48"
          />
        </Field>
        <Button
          onClick={() => {
            setLocalError(null);
            saveMut.mutate();
          }}
          disabled={!lang || saveMut.isPending}
        >
          {saveMut.isPending && <Loader2 className="animate-spin" />}
          Guardar cambios
        </Button>
        {languages.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            Con overrides:
            {languages.map(([l, n]) => (
              <button
                key={l}
                type="button"
                onClick={() => pickLanguage(l)}
                className="rounded-md"
              >
                <Badge
                  variant={l === lang ? "default" : "muted"}
                  className="cursor-pointer"
                >
                  {l} · {n}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </div>

      <FieldError message={localError} />

      {!lang ? (
        <InlineNotice>
          Elige un idioma para editar sus overrides.
          {allQuery.isLoading && " Cargando idiomas existentes…"}
        </InlineNotice>
      ) : keysQuery.isLoading || langQuery.isLoading ? (
        <SectionSpinner />
      ) : keysQuery.error || langQuery.error ? (
        <InlineNotice tone="warning">
          {String(
            (keysQuery.error ?? langQuery.error) instanceof Error
              ? ((keysQuery.error ?? langQuery.error) as Error).message
              : "No se pudo cargar el catálogo de keys."
          )}
        </InlineNotice>
      ) : (
        <div className="space-y-4">
          {sections.map(({ section, fullKeys }) => (
            <section key={section} className="rounded-lg border bg-card p-4">
              <h2 className="mb-3 font-mono text-sm font-semibold">
                {section}
              </h2>
              <div className="space-y-3">
                {fullKeys.map((key) => (
                  <KeyField
                    key={key}
                    fieldKey={key}
                    hasOverride={key in overrides}
                    value={drafts[key] ?? overrides[key] ?? ""}
                    dirty={
                      drafts[key] !== undefined &&
                      drafts[key] !==
                        (copiedFrom[key] ?? overrides[key] ?? "")
                    }
                    onChange={(v) =>
                      setDrafts((d) => ({ ...d, [key]: v }))
                    }
                    onRestore={
                      key in overrides ? () => setRestoring(key) : undefined
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {restoring && (
        <RestoreDialog
          language={lang}
          textKey={restoring}
          onClose={() => setRestoring(null)}
          onDeleted={() => {
            setDrafts((d) => {
              const next = { ...d };
              delete next[restoring];
              return next;
            });
            setCopiedFrom((c) => {
              const next = { ...c };
              delete next[restoring];
              return next;
            });
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One key = one field, with override indicator and restore action.
// ---------------------------------------------------------------------------
function KeyField({
  fieldKey,
  hasOverride,
  value,
  dirty,
  onChange,
  onRestore,
}: {
  fieldKey: string;
  hasOverride: boolean;
  value: string;
  dirty: boolean;
  onChange: (v: string) => void;
  onRestore?: () => void;
}) {
  const shared = {
    id: `pt-${fieldKey}`,
    value,
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => onChange(e.target.value),
    className: cn(
      "font-mono text-xs",
      hasOverride && "border-amber-300 dark:border-amber-800"
    ),
    placeholder: hasOverride ? undefined : "Default del repo (es)",
  };
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={shared.id}
          className="font-mono text-xs font-medium text-muted-foreground"
        >
          {fieldKey}
        </label>
        <div className="flex items-center gap-1.5">
          {dirty && (
            <span className="text-xs text-amber-600 dark:text-amber-400">
              sin guardar
            </span>
          )}
          <Badge variant={hasOverride ? "secondary" : "muted"}>
            {hasOverride ? "override" : "default"}
          </Badge>
          {onRestore && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={onRestore}
              title="Restaurar default"
              aria-label={`Restaurar default de ${fieldKey}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
      {isLongKey(fieldKey) ? (
        <Textarea {...shared} rows={4} />
      ) : (
        <Input {...shared} />
      )}
      {hasOverride && !value.trim() && (
        <p className="text-xs text-muted-foreground">
          Un body vacío no se guarda: usa «Restaurar default» para eliminar el
          override.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Restore-to-default confirmation (DELETE of a single key).
// ---------------------------------------------------------------------------
function RestoreDialog({
  language,
  textKey,
  onClose,
  onDeleted,
}: {
  language: string;
  textKey: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const invalidate = useInvalidatePromptTexts();
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => deletePromptText(language, textKey),
    onSuccess: () => {
      toast.success(`"${textKey}" en "${language}" volvió al default.`);
      onDeleted();
      invalidate();
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo restaurar."
      ),
  });

  return (
    <ConfirmDialog
      title="Restaurar default"
      description={
        <>
          Se eliminará la override de <code>{textKey}</code> en{" "}
          <strong>{language}</strong> y volverá a usarse el texto por defecto
          del repo (es).
        </>
      }
      confirmLabel="Restaurar"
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
