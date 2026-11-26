"use client";

// Mantenedor genérico de los catálogos de zonas de imagen (propiedades,
// restaurantes y actividades): misma pantalla parametrizada por el base path
// del API. Lista con búsqueda/filtros/paginación + diálogo crear/editar con
// editor de traducciones por idioma (upsert bulk + DELETE por idioma) y
// borrado físico con confirmación.
//
// Diferencias con NamedTypeCatalogPage: la clave de ruta es el `id` entero
// (es lo que referencian las imágenes), `code` es editable y nullable, no hay
// icon/color, las traducciones solo tienen `display_name`, sí hay DELETE y
// estos catálogos no viajan en la caché pública (sin cache_invalidated).

import { useMemo, useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Loader2, Pencil, Trash2 } from "lucide-react";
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
  FieldError,
  ForbiddenPanel,
  InlineNotice,
  Pagination,
  ToggleRow,
} from "@/components/console/console-ui";
import { ApiError } from "@/lib/api";
import {
  catk,
  createImageZone,
  deleteImageZone,
  deleteImageZoneTranslation,
  getImageZone,
  listImageZones,
  updateImageZone,
  upsertImageZoneTranslations,
  type CatalogListFilters,
} from "@/lib/catalogs";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import { useLanguageOptions } from "@/lib/hooks";
import type {
  ImageZone,
  ImageZoneCreate,
  ImageZonePatch,
  ImageZoneResource,
  ImageZoneSortField,
  ImageZoneTranslationPayload,
  SortOrder,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/** Slug del backend: minúsculas, dígitos y '_' (1–50 chars). Nullable: vacío
 *  limpia la columna. */
const SLUG_RE = /^[a-z0-9_]{1,50}$/;

const ACTIVE_OPTIONS = [
  { id: "true", label: "Activos" },
  { id: "false", label: "Inactivos" },
];

const SORT_OPTIONS: { id: ImageZoneSortField; label: string }[] = [
  { id: "sort_order", label: "Orden" },
  { id: "id", label: "Id" },
  { id: "code", label: "Código" },
  { id: "name", label: "Nombre" },
];

const ORDER_OPTIONS = [
  { id: "asc", label: "Ascendente" },
  { id: "desc", label: "Descendente" },
];

export interface ImageZoneCatalogProps {
  resource: ImageZoneResource;
  /** "Zonas de imagen" */
  title: string;
  /** "zona de imagen" (minúsculas, para mensajes) */
  singular: string;
  /** Texto del contador de uso: "imagen"/"imágenes de propiedades". */
  usageNoun: { one: string; many: string };
  description: string;
}

function usageLabel(count: number, noun: { one: string; many: string }) {
  return `${count} ${count === 1 ? noun.one : noun.many}`;
}

/** 409 del DELETE: `{error, usage_count}` — se muestra el `error` del backend
 *  tal cual y se sugiere desactivar en vez de borrar. */
function conflictUsageCount(err: unknown): number | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  const body = err.body as { usage_count?: unknown } | null;
  return typeof body?.usage_count === "number" ? body.usage_count : null;
}

export function ImageZoneCatalogPage(props: ImageZoneCatalogProps) {
  const { resource, title, singular, usageNoun, description } = props;
  const { isReady, isSuperuser } = useAuth();
  const qc = useQueryClient();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [active, setActive] = useState("");
  const [sortBy, setSortBy] = useState<ImageZoneSortField>("sort_order");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<ImageZone | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<ImageZone | null>(null);
  // Zona pendiente de confirmación para desactivar (usage_count > 0).
  const [disabling, setDisabling] = useState<{
    zone: ImageZone;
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
    queryKey: catk.imageZones(resource, filters),
    queryFn: () => listImageZones(resource, filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  // ["catalog-<r>"] cubre listas y detalles del recurso.
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: [`catalog-${resource}`] });
  };

  const toggleMut = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      updateImageZone(resource, id, { enabled }),
    onSuccess: (row) => {
      if (row.enabled) {
        toast.success(`"${row.name}" activada.`);
      } else if (typeof row.usage_count === "number") {
        toast.success(
          `"${row.name}" desactivada — ${usageLabel(row.usage_count, usageNoun)} mantienen el dato histórico.`
        );
      } else {
        toast.success(`"${row.name}" desactivada.`);
      }
      setDisabling(null);
      invalidate();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo actualizar."
      ),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteImageZone(resource, id),
    onSuccess: (_res, id) => {
      const row = rows.find((r) => r.id === id);
      toast.success(`${singular} "${row?.name ?? id}" eliminada.`);
      setDeleting(null);
      invalidate();
    },
    onError: (err) => {
      const used = conflictUsageCount(err);
      const message = err instanceof Error ? err.message : "No se pudo eliminar.";
      if (used !== null) {
        toast.error(message, {
          description: `Desactívala (queda fuera de las opciones nuevas) en vez de borrarla: ${usageLabel(used, usageNoun)} la referencian.`,
        });
        return;
      }
      toast.error(message);
    },
  });

  const requestToggle = async (item: ImageZone) => {
    if (!item.enabled) {
      toggleMut.mutate({ id: item.id, enabled: true });
      return;
    }
    // Desactivar con uso referenciado pide confirmación; usage_count solo
    // existe en el detalle.
    try {
      const detail = await qc.fetchQuery({
        queryKey: catk.imageZone(resource, item.id),
        queryFn: () => getImageZone(resource, item.id),
      });
      if (detail.usage_count > 0) {
        setDisabling({ zone: item, usageCount: detail.usage_count });
        return;
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo consultar el uso."
      );
      return;
    }
    toggleMut.mutate({ id: item.id, enabled: false });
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
        newLabel={`Nueva ${singular}`}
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
              placeholder="Buscar por código, nombre o traducción…"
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
              setSortBy(v as ImageZoneSortField);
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
              <TableHead className="w-16">Id</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Traducciones</TableHead>
              <TableHead className="w-20">Orden</TableHead>
              <TableHead>Activa</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={7}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((item) => {
              // `translations` viene embebido en el listado (sin N+1).
              const langs = item.translations ?? [];
              return (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-sm">
                    {item.id}
                  </TableCell>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="font-mono">
                    {item.code ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {langs.length === 0 ? (
                      <Badge
                        variant="outline"
                        className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                      >
                        sin traducciones
                      </Badge>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {langs.map((t) => (
                          <Badge
                            key={t.language}
                            variant="muted"
                            title={t.display_name}
                          >
                            {t.language}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {item.sort_order}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={item.enabled}
                      onCheckedChange={() => void requestToggle(item)}
                      disabled={toggleMut.isPending}
                      aria-label={`Activar ${item.name}`}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setEditing(item)}
                      aria-label={`Editar ${item.name}`}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleting(item)}
                      aria-label={`Eliminar ${item.name}`}
                    >
                      <Trash2 />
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
        <ImageZoneDialog
          mode="create"
          config={props}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <ImageZoneDialog
          mode="edit"
          config={props}
          item={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {disabling && (
        <ConfirmDialog
          title={`Desactivar ${disabling.zone.name}`}
          description={
            <>
              {usageLabel(disabling.usageCount, usageNoun)} usan esta{" "}
              {singular}; se mantendrá el dato histórico pero no aparecerá en
              opciones nuevas.
            </>
          }
          confirmLabel="Desactivar"
          destructive
          pending={toggleMut.isPending}
          onConfirm={() =>
            toggleMut.mutate({ id: disabling.zone.id, enabled: false })
          }
          onClose={() => setDisabling(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Eliminar ${deleting.name}`}
          description={
            <>
              Se eliminará la {singular} <code>#{deleting.id}</code> y sus
              traducciones. Si hay {usageNoun.many} usándola el backend
              rechaza el borrado: en ese caso desactívala en vez de borrarla.
            </>
          }
          confirmLabel="Eliminar"
          destructive
          pending={deleteMut.isPending}
          onConfirm={() => deleteMut.mutate(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialog crear/editar. Al crear se manda el mapa de traducciones inline en el
// POST (misma transacción) y el diálogo pasa a modo edición con la fila nueva.
// ---------------------------------------------------------------------------
function ImageZoneDialog({
  mode: initialMode,
  config,
  item,
  onClose,
}: {
  mode: "create" | "edit";
  config: ImageZoneCatalogProps;
  item?: ImageZone;
  onClose: () => void;
}) {
  const { resource, singular, usageNoun } = config;
  const qc = useQueryClient();
  const { isSuperuser } = useAuth();

  // Tras crear, `created` toma el lugar de `item` y el diálogo queda en edit.
  const [created, setCreated] = useState<ImageZone | null>(null);
  const mode = created ? "edit" : initialMode;
  const current = created ?? item;

  const [name, setName] = useState(item?.name ?? "");
  const [code, setCode] = useState(item?.code ?? "");
  const [sortOrder, setSortOrder] = useState(String(item?.sort_order ?? 0));
  const [enabled, setEnabled] = useState(item?.enabled ?? true);
  // Edits de traducciones por idioma: draft presente = el usuario tocó ese
  // idioma; el valor base viene del detalle.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [deletingLang, setDeletingLang] = useState<string | null>(null);

  const nameVal = name.trim();
  const codeVal = code.trim();
  const codeErr =
    codeVal && !SLUG_RE.test(codeVal)
      ? "Minúsculas, dígitos y '_' (1–50 caracteres)."
      : null;

  const detail = useQuery({
    queryKey: catk.imageZone(resource, current?.id ?? 0),
    queryFn: () => getImageZone(resource, current!.id),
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

  const valueOf = (lang: string): string =>
    drafts[lang] ?? existing.get(lang)?.display_name ?? "";
  const isDirty = (lang: string): boolean =>
    drafts[lang] !== undefined &&
    drafts[lang] !== (existing.get(lang)?.display_name ?? "");

  // Traducciones editadas con display_name no vacío (las vacías nuevas se
  // omiten; una existente vaciada solo se quita con DELETE).
  const buildTranslationsPayload = () => {
    const payload: Record<string, ImageZoneTranslationPayload> = {};
    for (const { id: lang } of languages) {
      if (!isDirty(lang)) continue;
      const v = valueOf(lang).trim();
      if (!v) {
        if (existing.has(lang)) {
          throw new Error(
            `"${lang}": display_name vacío — usa el botón de eliminar para quitar la traducción.`
          );
        }
        continue;
      }
      payload[lang] = { display_name: v };
    }
    return payload;
  };

  const saveMut = useMutation({
    mutationFn: async (): Promise<ImageZone & { usage_count?: number }> => {
      if (codeErr) throw new Error(`Código: ${codeErr}`);
      const so = Number(sortOrder);
      if (sortOrder.trim() === "" || !Number.isInteger(so) || so < 0) {
        throw new Error("sort_order debe ser un entero ≥ 0.");
      }
      const payload = buildTranslationsPayload();

      if (initialMode === "create" && !created) {
        // `name` es opcional solo si van traducciones (el backend lo deriva
        // de la `es`); sin ninguna de las dos cosas el backend responde 400.
        if (!nameVal && !Object.keys(payload).length) {
          throw new Error(
            "Indica el nombre legacy o al menos una traducción (display_name por idioma)."
          );
        }
        const body: ImageZoneCreate = { sort_order: so, enabled };
        if (nameVal) body.name = nameVal;
        if (codeVal) body.code = codeVal;
        if (Object.keys(payload).length) body.translations = payload;
        return createImageZone(resource, body);
      }

      const target = current!;
      // PATCH solo con los campos que cambiaron; `code` vaciado se manda como
      // null explícito (limpia la columna).
      const patch: ImageZonePatch = {};
      if (!nameVal) throw new Error("El nombre no puede quedar vacío.");
      if (nameVal !== target.name) patch.name = nameVal;
      if (codeVal !== (target.code ?? "")) patch.code = codeVal || null;
      if (so !== target.sort_order) patch.sort_order = so;
      if (enabled !== target.enabled) patch.enabled = enabled;

      let row: ImageZone & { usage_count?: number } = target;
      if (Object.keys(patch).length) {
        row = await updateImageZone(resource, target.id, patch);
      }
      if (Object.keys(payload).length) {
        await upsertImageZoneTranslations(resource, target.id, payload);
      }
      return row;
    },
    onSuccess: (row) => {
      void qc.invalidateQueries({ queryKey: [`catalog-${resource}`] });
      if (initialMode === "create" && !created) {
        toast.success(`${singular} "${row.name}" creada.`);
        setCreated(row);
        setName(row.name);
        setCode(row.code ?? "");
        setSortOrder(String(row.sort_order));
        setEnabled(row.enabled);
        setDrafts({});
        return;
      }
      if (!row.enabled && typeof row.usage_count === "number") {
        toast.success(
          `"${row.name}" actualizada — ${usageLabel(row.usage_count, usageNoun)} mantienen el dato histórico.`
        );
      } else {
        toast.success(`"${row.name}" actualizada.`);
      }
      onClose();
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Error al guardar."),
  });

  const delMut = useMutation({
    mutationFn: (language: string) =>
      deleteImageZoneTranslation(resource, current!.id, language),
    onSuccess: (_res, language) => {
      toast.success(`Traducción "${language}" eliminada.`);
      setDeletingLang(null);
      setDrafts((d) => {
        const next = { ...d };
        delete next[language];
        return next;
      });
      void qc.invalidateQueries({ queryKey: [`catalog-${resource}`] });
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo eliminar."
      ),
  });

  const usageCount = detail.data?.usage_count;
  const warnDisable =
    mode === "edit" &&
    !enabled &&
    typeof usageCount === "number" &&
    usageCount > 0;

  return (
    <Dialog open onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? `Nueva ${singular}`
              : `Editar ${current!.name}`}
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
              <InlineNotice>
                Las imágenes referencian el id <code>#{current!.id}</code>, no
                el código: tanto el nombre como el código se pueden renombrar
                sin romper nada.
              </InlineNotice>
              {typeof usageCount === "number" && (
                <InlineNotice>
                  En uso por {usageLabel(usageCount, usageNoun)}.
                </InlineNotice>
              )}
              {warnDisable && (
                <InlineNotice tone="warning">
                  {usageLabel(usageCount, usageNoun)} usan esta {singular}; se
                  mantendrá el dato histórico pero no aparecerá en opciones
                  nuevas.
                </InlineNotice>
              )}
            </div>
          )}
          <Field label="Nombre (legacy es)" htmlFor="iz-name">
            <Input
              id="iz-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Terraza"
            />
            <p className="text-xs text-muted-foreground">
              Nombre legacy en español que todavía leen algunas vistas del
              backend: conviene mantenerlo igual a la traducción{" "}
              <code>es</code>.
              {mode === "create" &&
                " Si lo dejas vacío se deriva de la traducción es."}
            </p>
          </Field>
          <Field label="Código" htmlFor="iz-code">
            <Input
              id="iz-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="terraza"
              className="font-mono"
            />
            <FieldError message={codeErr} />
            <p className="text-xs text-muted-foreground">
              Opcional: vacío limpia la columna.
            </p>
          </Field>
          <Field label="Orden" htmlFor="iz-sort">
            <Input
              id="iz-sort"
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
              label="Activa"
              hint={`Solo las ${config.title.toLowerCase()} activas aparecen como opción.`}
              checked={enabled}
              onChange={(v: boolean) => setEnabled(v)}
            />
          </div>

          <div className="space-y-3 border-t pt-4 sm:col-span-2">
            <div>
              <h3 className="text-sm font-semibold">Traducciones</h3>
              <p className="text-xs text-muted-foreground">
                {mode === "create"
                  ? "Se guardan junto con la zona en un solo request; si un idioma no existe en el catálogo se revierte el alta completa."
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
                    <section key={lang.id} className="rounded-md border p-3">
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
                          <Badge variant={hasExisting ? "secondary" : "muted"}>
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
                      <Input
                        value={v}
                        onChange={(e) =>
                          setDrafts((d) => ({
                            ...d,
                            [lang.id]: e.target.value,
                          }))
                        }
                        placeholder="Nombre visible"
                        aria-label={`display_name ${lang.id}`}
                        className={cn(
                          hasExisting &&
                            "border-amber-300 dark:border-amber-800"
                        )}
                      />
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

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {mode === "edit" && created ? "Cerrar" : "Cancelar"}
            </Button>
            <Button
              type="submit"
              disabled={
                saveMut.isPending || delMut.isPending || Boolean(codeErr)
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
              <code>{current.name}</code>. El resto de idiomas no se toca.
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
