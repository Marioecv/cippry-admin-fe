"use client";

// Mantenedor genérico de los catálogos multi-idioma cuisine_types,
// activity_types, property_types y los listing kinds: misma pantalla
// parametrizada por el base path del API.
// Lista con búsqueda/filtros/paginación + diálogo crear/editar con editor de
// traducciones por idioma (upsert bulk + DELETE por idioma).

import { useMemo, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Loader2, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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
import {
  Field,
  FilterBar,
  PageHeader,
  SearchInput,
  StateRow,
} from "@/components/geo/section-ui";
import {
  ConfirmDialog,
  DateText,
  FieldError,
  ForbiddenPanel,
  InlineNotice,
  Pagination,
  ToggleRow,
} from "@/components/console/console-ui";
import {
  COLOR_RE,
  ICON_RE,
  NamedTypeIcon,
  lucideIcon,
  namedTypeLabel,
} from "@/components/console/named-type-ui";
import {
  catk,
  createNamedType,
  deleteNamedTypeTranslation,
  getNamedType,
  listNamedTypes,
  listNamedTypeTranslations,
  updateNamedType,
  upsertNamedTypeTranslations,
  type CatalogListFilters,
} from "@/lib/catalogs";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import { useLanguageOptions } from "@/lib/hooks";
import type {
  CacheWriteInfo,
  NamedType,
  NamedTypeCreate,
  NamedTypePatch,
  NamedTypePatchResponse,
  NamedTypeResource,
  NamedTypeSortField,
  NamedTypeTranslationPayload,
  SortOrder,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/** Slug del backend: minúsculas, dígitos y '_' (1–50 chars). */
const SLUG_RE = /^[a-z0-9_]{1,50}$/;
// FULL_COLOR_RE limita al formato que acepta <input type="color">.
const FULL_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Writes que devuelven `cache_invalidated: false` (flush de Redis fallido)
 *  o `warnings`: mismo patrón que embedding-migration — avisar, no tragar.
 *  El cambio ya quedó guardado: es un warning, no un error. */
function toastCacheWarnings(res: CacheWriteInfo | undefined) {
  if (!res) return;
  const warnings = res.warnings ?? [];
  if (res.cache_invalidated === false) {
    toast.warning(
      warnings[0] ??
        "No se pudo invalidar la caché Redis: se requiere intervención manual."
    );
  }
  for (const w of res.cache_invalidated === false ? warnings.slice(1) : warnings) {
    toast.warning(w);
  }
}

const ACTIVE_OPTIONS = [
  { id: "true", label: "Activos" },
  { id: "false", label: "Inactivos" },
];

const SORT_OPTIONS: { id: NamedTypeSortField; label: string }[] = [
  { id: "sort_order", label: "Orden" },
  { id: "code", label: "Código" },
  { id: "created_at", label: "Creado" },
  { id: "updated_at", label: "Actualizado" },
];

const ORDER_OPTIONS = [
  { id: "asc", label: "Ascendente" },
  { id: "desc", label: "Descendente" },
];

export interface NamedTypeCatalogProps {
  resource: NamedTypeResource;
  /** "Tipos de cocina" */
  title: string;
  /** "tipo de cocina" (minúsculas, para mensajes) */
  singular: string;
  /** Texto del contador de uso: "restaurante"/"restaurantes". */
  usageNoun: { one: string; many: string };
  description: string;
  /**
   * property-types acepta `translations` dentro de POST/PATCH (upsert
   * atómico en un solo request) y exige ≥1 traducción al crear. Sin el flag
   * se usa PATCH + PUT bulk del sub-recurso /translations.
   */
  inlineTranslations?: boolean;
  /**
   * Editor de traducciones en el diálogo de creación (van inline en el POST).
   * Default: "required" con `inlineTranslations`; si no, el diálogo de
   * creación no las muestra (se cargan tras crear). Los listing kinds las
   * aceptan opcionales en el POST y se editan con el PUT bulk.
   */
  createTranslations?: "required" | "optional";
}

function usageLabel(count: number, noun: { one: string; many: string }) {
  return `${count} ${count === 1 ? noun.one : noun.many}`;
}

export function NamedTypeCatalogPage(props: NamedTypeCatalogProps) {
  const { resource, title, singular, usageNoun, description } = props;
  const { isReady, isSuperuser } = useAuth();
  const qc = useQueryClient();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [active, setActive] = useState("");
  const [sortBy, setSortBy] =
    useState<NamedTypeSortField>("sort_order");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<NamedType | null>(null);
  const [creating, setCreating] = useState(false);
  // Code pendiente de confirmación para desactivar (usage_count > 0).
  const [disabling, setDisabling] = useState<{
    code: string;
    usageCount: number;
  } | null>(null);

  const filters: CatalogListFilters = {
    q: debouncedQ || undefined,
    active: active || undefined,
    sort_by: sortBy,
    order,
    page,
    page_size: pageSize,
  };
  const query = useQuery({
    queryKey: catk.namedTypes(resource, filters),
    queryFn: () => listNamedTypes(resource, filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  // El listado no incluye conteo de traducciones: un GET paralelo por code
  // visible (todas cacheadas bajo la key de los codes de la página).
  const codesKey = rows.map((r) => r.code).join(",");
  const i18nQuery = useQuery({
    queryKey: catk.namedTypeI18n(resource, codesKey),
    queryFn: () =>
      Promise.all(
        rows.map((r) =>
          listNamedTypeTranslations(resource, r.code).catch(() => ({
            items: [],
            total: 0,
          }))
        )
      ).then((res) =>
        Object.fromEntries(res.map((t, i) => [rows[i].code, t.total]))
      ),
    enabled: isSuperuser && rows.length > 0,
    staleTime: 30_000,
  });
  const i18nCount: Record<string, number> = i18nQuery.data ?? {};

  const invalidate = () => {
    // ["catalog-<r>"] cubre listas y detalles; ["catalog-<r>-i18n"] los
    // conteos de traducciones.
    void qc.invalidateQueries({ queryKey: [`catalog-${resource}`] });
    void qc.invalidateQueries({ queryKey: [`catalog-${resource}-i18n`] });
  };

  const toggleMut = useMutation({
    mutationFn: ({ code, enabled }: { code: string; enabled: boolean }) =>
      updateNamedType(resource, code, { enabled }),
    onSuccess: (row) => {
      toastCacheWarnings(row);
      if (row.enabled) {
        toast.success(`"${row.code}" activado.`);
      } else if (typeof row.usage_count === "number") {
        // Echo del PATCH con usage_count (property-types).
        toast.success(
          `"${row.code}" desactivado — ${usageLabel(row.usage_count, usageNoun)} mantienen el dato histórico.`
        );
      } else {
        toast.success(`"${row.code}" desactivado.`);
      }
      setDisabling(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo actualizar."
      ),
  });

  const requestToggle = async (item: NamedType) => {
    if (!item.enabled) {
      toggleMut.mutate({ code: item.code, enabled: true });
      return;
    }
    // Desactivar con uso referenciado pide confirmación; usage_count solo
    // existe en el detalle.
    try {
      const detail = await qc.fetchQuery({
        queryKey: catk.namedType(resource, item.code),
        queryFn: () => getNamedType(resource, item.code),
      });
      if (detail.usage_count > 0) {
        setDisabling({ code: item.code, usageCount: detail.usage_count });
        return;
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo consultar el uso."
      );
      return;
    }
    toggleMut.mutate({ code: item.code, enabled: false });
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader title={title} description={description} />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        onNew={() => setCreating(true)}
        newLabel={`Nuevo ${singular}`}
      />

      <FilterBar>
        <div className="sm:col-span-2">
          <Field label="Búsqueda">
            <SearchInput
              value={q}
              onChange={(v: string) => {
                setQ(v);
                resetPage();
              }}
              placeholder="Buscar por código o nombre…"
            />
          </Field>
        </div>
        <Field label="Estado">
          <FkSelect
            value={active}
            onChange={(v: string) => {
              setActive(v);
              resetPage();
            }}
            options={ACTIVE_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Ordenar por">
          <FkSelect
            value={sortBy}
            onChange={(v: string) => {
              setSortBy(v as NamedTypeSortField);
              resetPage();
            }}
            options={SORT_OPTIONS}
            placeholder="Orden"
          />
        </Field>
        <Field label="Orden">
          <FkSelect
            value={order}
            onChange={(v: string) => {
              setOrder(v as SortOrder);
              resetPage();
            }}
            options={ORDER_OPTIONS}
            placeholder="Ascendente"
          />
        </Field>
      </FilterBar>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Orden</TableHead>
              <TableHead className="w-14">Icono</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Traducciones</TableHead>
              <TableHead>Activo</TableHead>
              <TableHead>Actualizado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={8}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((item) => {
              const count = i18nCount[item.code];
              return (
                <TableRow key={item.code}>
                  <TableCell className="font-mono text-sm">
                    {item.sort_order}
                  </TableCell>
                  <TableCell>
                    <NamedTypeIcon icon={item.icon} color={item.color} />
                  </TableCell>
                  <TableCell className="font-mono">{item.code}</TableCell>
                  <TableCell>
                    {item.translations?.length ? (
                      namedTypeLabel(item)
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {count === undefined ? (
                      i18nQuery.isLoading ? (
                        <Badge variant="muted">…</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )
                    ) : count === 0 ? (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                      >
                        sin traducciones
                      </Badge>
                    ) : (
                      <Badge variant="muted">
                        {count} idioma{count === 1 ? "" : "s"}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={item.enabled}
                      onCheckedChange={() => void requestToggle(item)}
                      disabled={toggleMut.isPending}
                      aria-label={`Activar ${item.code}`}
                    />
                  </TableCell>
                  <TableCell>
                    <DateText value={item.updated_at} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditing(item)}
                      aria-label={`Editar ${item.code}`}
                    >
                      <Pencil />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Pagination
        page={query.data?.page ?? page}
        pageSize={query.data?.page_size ?? pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={(s: number) => {
          setPageSize(s);
          resetPage();
        }}
        isFetching={query.isFetching && !query.isLoading}
      />

      {creating && (
        <NamedTypeDialog mode="create" config={props} onClose={() => setCreating(false)} />
      )}
      {editing && (
        <NamedTypeDialog
          mode="edit"
          config={props}
          item={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {disabling && (
        <ConfirmDialog
          title={`Desactivar ${disabling.code}`}
          description={
            <>
              {usageLabel(disabling.usageCount, usageNoun)} usan este{" "}
              {singular}; se mantendrá el dato histórico pero no aparecerá en
              opciones nuevas.
            </>
          }
          confirmLabel="Desactivar"
          destructive
          pending={toggleMut.isPending}
          onConfirm={() =>
            toggleMut.mutate({ code: disabling.code, enabled: false })
          }
          onClose={() => setDisabling(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialog crear/editar. En "create" el code se valida como slug y queda
// bloqueado al crearse: el diálogo pasa a modo edición para cargar las
// traducciones en el mismo paso.
// ---------------------------------------------------------------------------
interface I18nDraft {
  name: string;
  desc: string;
}

/** Vacía icon/color: en el PATCH viaja `null` explícito (limpia el campo). */
function ClearButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="shrink-0"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <X />
    </Button>
  );
}

function NamedTypeDialog({
  mode: initialMode,
  config,
  item,
  onClose,
}: {
  mode: "create" | "edit";
  config: NamedTypeCatalogProps;
  item?: NamedType;
  onClose: () => void;
}) {
  const { resource, singular, usageNoun, inlineTranslations } = config;
  const createTranslations =
    config.createTranslations ?? (inlineTranslations ? "required" : undefined);
  const qc = useQueryClient();
  const { isSuperuser } = useAuth();

  // Tras crear, `created` toma el lugar de `item` y el diálogo queda en edit.
  const [created, setCreated] = useState<NamedType | null>(null);
  const mode = created ? "edit" : initialMode;
  const current = created ?? item;

  const [code, setCode] = useState(item?.code ?? "");
  const [sortOrder, setSortOrder] = useState(
    String(item?.sort_order ?? 0)
  );
  const [enabled, setEnabled] = useState(item?.enabled ?? true);
  // Metadata visual por ítem (no por idioma): van en el PATCH/POST de la
  // fila, nunca dentro de `translations`. Vacío = null (campo limpio).
  const [icon, setIcon] = useState(item?.icon ?? "");
  const [color, setColor] = useState(item?.color ?? "");
  // Edits de traducciones por idioma: draft presente = el usuario tocó esa
  // sección; el valor base viene del detalle.
  const [drafts, setDrafts] = useState<Record<string, I18nDraft>>({});
  const [deletingLang, setDeletingLang] = useState<string | null>(null);

  const iconVal = icon.trim();
  const colorVal = color.trim();
  const iconErr =
    iconVal && !ICON_RE.test(iconVal)
      ? "Minúsculas, dígitos y '-' (1–50 caracteres)."
      : null;
  const colorErr =
    colorVal && !COLOR_RE.test(colorVal)
      ? "Hex CSS con '#' (#rgb, #rgba, #rrggbb o #rrggbbaa)."
      : null;
  const iconUnknown = Boolean(iconVal && !iconErr && !lucideIcon(iconVal));

  const detail = useQuery({
    queryKey: catk.namedType(resource, current?.code ?? ""),
    queryFn: () => getNamedType(resource, current!.code),
    enabled: mode === "edit" && Boolean(current),
  });

  const existing = useMemo(
    () =>
      new Map(
        (detail.data?.translations ?? []).map((t) => [t.language, t])
      ),
    [detail.data]
  );

  // Idiomas = catálogo habilitado ∪ idiomas que ya tienen traducción (estos
  // últimos pueden estar deshabilitados pero aún editables/eliminables).
  const langCatalog = useLanguageOptions(isSuperuser);
  const languages = useMemo(() => {
    const seen = new Map<string, string>();
    for (const l of langCatalog.data ?? []) {
      if (!seen.has(l.code)) seen.set(l.code, `${l.code} — ${l.name}`);
    }
    for (const t of detail.data?.translations ?? []) {
      if (!seen.has(t.language)) seen.set(t.language, t.language);
    }
    return [...seen.entries()].map(([id, label]) => ({ id, label }));
  }, [langCatalog.data, detail.data]);

  const valueOf = (lang: string): I18nDraft =>
    drafts[lang] ?? {
      name: existing.get(lang)?.display_name ?? "",
      desc: existing.get(lang)?.description ?? "",
    };
  const isDirty = (lang: string): boolean => {
    const d = drafts[lang];
    if (!d) return false;
    const e = existing.get(lang);
    return (
      d.name !== (e?.display_name ?? "") ||
      d.desc !== (e?.description ?? "")
    );
  };
  const setDraft = (lang: string, patch: Partial<I18nDraft>) =>
    setDrafts((d) => ({ ...d, [lang]: { ...valueOf(lang), ...patch } }));

  // Traducciones editadas con display_name no vacío (las vacías nuevas se
  // omiten; una existente vaciada solo se quita con DELETE).
  const buildTranslationsPayload = () => {
    const payload: Record<string, NamedTypeTranslationPayload> = {};
    for (const { id: lang } of languages) {
      if (!isDirty(lang)) continue;
      const v = valueOf(lang);
      if (!v.name.trim()) {
        if (existing.has(lang)) {
          throw new Error(
            `"${lang}": display_name vacío — usa el botón de eliminar para quitar la traducción.`
          );
        }
        if (v.desc.trim()) {
          throw new Error(
            `"${lang}": display_name es requerido para guardar la traducción.`
          );
        }
        continue;
      }
      payload[lang] = {
        display_name: v.name.trim(),
        description: v.desc.trim() || null,
      };
    }
    return payload;
  };

  const saveMut = useMutation({
    mutationFn: async (): Promise<{
      row: NamedTypePatchResponse;
      writes: CacheWriteInfo[];
    }> => {
      if (iconErr) {
        throw new Error(`Icono: ${iconErr}`);
      }
      if (colorErr) {
        throw new Error(`Color: ${colorErr}`);
      }
      if (initialMode === "create" && !created) {
        const c = code.trim();
        if (!SLUG_RE.test(c)) {
          throw new Error(
            "El código debe ser un slug: minúsculas, dígitos y '_' (1–50 caracteres)."
          );
        }
        const so = Number(sortOrder);
        const body: NamedTypeCreate = { code: c, enabled };
        if (sortOrder.trim() !== "") {
          if (!Number.isInteger(so) || so < 0) {
            throw new Error("sort_order debe ser un entero ≥ 0.");
          }
          body.sort_order = so;
        }
        if (iconVal) body.icon = iconVal;
        if (colorVal) body.color = colorVal;
        if (createTranslations) {
          // Creación atómica: code + traducciones en el mismo POST.
          const payload = buildTranslationsPayload();
          if (!Object.keys(payload).length) {
            if (createTranslations === "required") {
              throw new Error(
                "Agrega al menos una traducción (display_name por idioma)."
              );
            }
          } else {
            body.translations = payload;
          }
        }
        const res = await createNamedType(resource, body);
        return { row: res, writes: [res] };
      }

      const target = current!;
      const so = Number(sortOrder);
      if (sortOrder.trim() === "" || !Number.isInteger(so) || so < 0) {
        throw new Error("sort_order debe ser un entero ≥ 0.");
      }
      const payload = buildTranslationsPayload();

      // PATCH solo con los campos que cambiaron; `code` nunca se envía.
      // icon/color vaciados se mandan como null explícito (limpia el campo);
      // los campos no tocados no viajan.
      const patch: NamedTypePatch = {};
      if (so !== target.sort_order) patch.sort_order = so;
      if (enabled !== target.enabled) patch.enabled = enabled;
      if (iconVal !== (target.icon ?? "")) patch.icon = iconVal || null;
      if (colorVal !== (target.color ?? "")) patch.color = colorVal || null;

      if (inlineTranslations) {
        // property-types: un solo PATCH con campos + traducciones.
        if (Object.keys(payload).length) patch.translations = payload;
        if (!Object.keys(patch).length) return { row: target, writes: [] };
        const res = await updateNamedType(resource, target.code, patch);
        return { row: res, writes: [res] };
      }
      // Resto: PATCH de campos + upsert bulk del sub-recurso /translations.
      const writes: CacheWriteInfo[] = [];
      if (Object.keys(patch).length) {
        writes.push(await updateNamedType(resource, target.code, patch));
      }
      if (Object.keys(payload).length) {
        writes.push(
          await upsertNamedTypeTranslations(resource, target.code, payload)
        );
      }
      return { row: target, writes };
    },
    onSuccess: ({ row, writes }) => {
      void qc.invalidateQueries({ queryKey: [`catalog-${resource}`] });
      void qc.invalidateQueries({
        queryKey: [`catalog-${resource}-i18n`],
      });
      for (const w of writes) toastCacheWarnings(w);
      if (initialMode === "create" && !created) {
        toast.success(`${singular} "${row.code}" creado.`);
        setCreated(row);
        setDrafts({});
        return;
      }
      if (!row.enabled && typeof row.usage_count === "number") {
        toast.success(
          `"${row.code}" actualizado — ${usageLabel(row.usage_count, usageNoun)} mantienen el dato histórico.`
        );
      } else {
        toast.success(`"${row.code}" actualizado.`);
      }
      onClose();
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Error al guardar."),
  });

  const delMut = useMutation({
    mutationFn: (language: string) =>
      deleteNamedTypeTranslation(resource, current!.code, language),
    onSuccess: (res, language) => {
      toastCacheWarnings(res);
      toast.success(`Traducción "${language}" eliminada.`);
      setDeletingLang(null);
      setDrafts((d) => {
        const next = { ...d };
        delete next[language];
        return next;
      });
      void qc.invalidateQueries({ queryKey: [`catalog-${resource}`] });
      void qc.invalidateQueries({
        queryKey: [`catalog-${resource}-i18n`],
      });
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo eliminar."
      ),
  });

  const usageCount = detail.data?.usage_count;
  const warnDisable =
    mode === "edit" && !enabled && typeof usageCount === "number" && usageCount > 0;

  return (
    <Dialog open onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? `Nuevo ${singular}`
              : `Editar ${current!.code}`}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
          }}
        >
          {mode === "edit" && (
            <div className="space-y-2 sm:col-span-2">
              <InlineNotice tone="warning">
                El código no se puede renombrar: quedaría huérfano en los
                datos que lo referencian. Para cambiarlo, desactiva este y crea
                uno nuevo.
              </InlineNotice>
              {typeof usageCount === "number" && (
                <InlineNotice>
                  En uso por {usageLabel(usageCount, usageNoun)}.
                </InlineNotice>
              )}
              {warnDisable && (
                <InlineNotice tone="warning">
                  {usageLabel(usageCount, usageNoun)} usan este {singular}; se
                  mantendrá el dato histórico pero no aparecerá en opciones
                  nuevas.
                </InlineNotice>
              )}
            </div>
          )}
          <Field label="Código *" htmlFor="nt-code">
            <Input
              id="nt-code"
              value={mode === "create" ? code : current!.code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="italian"
              disabled={mode === "edit"}
              className="font-mono"
            />
          </Field>
          <Field label="Orden" htmlFor="nt-sort">
            <Input
              id="nt-sort"
              type="number"
              min={0}
              step={1}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="font-mono"
            />
          </Field>
          <div className="sm:col-span-2">
            <ToggleRow
              label="Activo"
              hint={`Solo los ${config.title.toLowerCase()} activos aparecen como opción.`}
              checked={enabled}
              onChange={(v: boolean) => setEnabled(v)}
            />
          </div>

          <Field label="Icono (Lucide)" htmlFor="nt-icon">
            <div className="flex items-center gap-2">
              <Input
                id="nt-icon"
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                placeholder="building-2"
                className="font-mono"
              />
              <ClearButton
                label="Limpiar icono"
                disabled={!icon}
                onClick={() => setIcon("")}
              />
            </div>
            <FieldError message={iconErr} />
          </Field>
          <Field label="Color" htmlFor="nt-color">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={FULL_COLOR_RE.test(colorVal) ? colorVal : "#9ca3af"}
                onChange={(e) => setColor(e.target.value)}
                className="h-9 w-10 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
                aria-label="Selector de color"
              />
              <Input
                id="nt-color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="#ea580c"
                className="font-mono"
              />
              <ClearButton
                label="Limpiar color"
                disabled={!color}
                onClick={() => setColor("")}
              />
            </div>
            <FieldError message={colorErr} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Previsualización">
              <div className="flex h-9 items-center gap-2">
                <NamedTypeIcon
                  icon={iconVal || null}
                  color={colorVal || null}
                  className="h-5 w-5"
                />
                <code className="font-mono text-xs text-muted-foreground">
                  {iconVal || "(sin icono)"}
                </code>
              </div>
            </Field>
          </div>
          {iconUnknown && (
            <div className="sm:col-span-2">
              <InlineNotice tone="warning">
                “{iconVal}” no coincide con ningún icono de Lucide: el valor
                se guarda igual, pero el FE público mostrará su icono
                genérico.
              </InlineNotice>
            </div>
          )}

          {(mode === "edit" || createTranslations) && (
            <div className="space-y-3 border-t pt-4 sm:col-span-2">
              <div>
                <h3 className="text-sm font-semibold">Traducciones</h3>
                <p className="text-xs text-muted-foreground">
                  {mode === "create"
                    ? createTranslations === "required"
                      ? "Se requiere al menos un idioma con display_name; se guardan junto con el code en un solo request."
                      : "Opcional: los idiomas con display_name se guardan junto con el code en un solo request."
                    : "Un idioma sin display_name no se guarda; para quitar una traducción existente usa el botón de eliminar."}
                </p>
              </div>
              {detail.isLoading || langCatalog.isLoading ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : detail.error ? (
                <FieldError
                  message={
                    detail.error instanceof Error
                      ? detail.error.message
                      : "No se pudieron cargar las traducciones."
                  }
                />
              ) : (
                <div className="space-y-3">
                  {languages.map((lang) => {
                    const v = valueOf(lang.id);
                    const hasExisting = existing.has(lang.id);
                    return (
                      <section
                        key={lang.id}
                        className="rounded-md border p-3"
                      >
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            {lang.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isDirty(lang.id) && (
                              <span className="text-xs text-amber-600 dark:text-amber-400">
                                sin guardar
                              </span>
                            )}
                            <Badge
                              variant={hasExisting ? "secondary" : "muted"}
                            >
                              {hasExisting ? "traducido" : "sin traducir"}
                            </Badge>
                            {hasExisting && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => setDeletingLang(lang.id)}
                                title={`Eliminar traducción ${lang.id}`}
                                aria-label={`Eliminar traducción ${lang.id}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Input
                            value={v.name}
                            onChange={(e) =>
                              setDraft(lang.id, { name: e.target.value })
                            }
                            placeholder="Nombre visible"
                            aria-label={`display_name ${lang.id}`}
                            className={cn(
                              hasExisting &&
                                "border-amber-300 dark:border-amber-800"
                            )}
                          />
                          <Textarea
                            value={v.desc}
                            onChange={(e) =>
                              setDraft(lang.id, { desc: e.target.value })
                            }
                            placeholder="Descripción (opcional)"
                            rows={2}
                            aria-label={`description ${lang.id}`}
                            className="text-xs"
                          />
                        </div>
                      </section>
                    );
                  })}
                  {languages.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      No hay idiomas habilitados en el catálogo.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {mode === "edit" && created ? "Cerrar" : "Cancelar"}
            </Button>
            <Button
              type="submit"
              disabled={
                saveMut.isPending ||
                delMut.isPending ||
                Boolean(iconErr) ||
                Boolean(colorErr)
              }
            >
              {saveMut.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {deletingLang && current && (
        <ConfirmDialog
          title={`Eliminar traducción "${deletingLang}"`}
          description={
            <>
              Se eliminará la traducción en <code>{deletingLang}</code> de{" "}
              <code>{current.code}</code>. El resto de idiomas no se toca.
            </>
          }
          confirmLabel="Eliminar"
          destructive
          pending={delMut.isPending}
          onConfirm={() => delMut.mutate(deletingLang)}
          onClose={() => setDeletingLang(null)}
        />
      )}
    </Dialog>
  );
}
