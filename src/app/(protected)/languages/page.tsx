"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
  BoolCell,
  ForbiddenPanel,
  Pagination,
  ToggleRow,
} from "@/components/console/console-ui";
import {
  catk,
  createLanguage,
  getLanguage,
  listLanguages,
  updateLanguage,
  type CatalogListFilters,
} from "@/lib/catalogs";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type { CatalogLanguage, SortOrder } from "@/lib/types";

const ACTIVE_OPTIONS = [
  { id: "true", label: "Habilitados" },
  { id: "false", label: "Deshabilitados" },
];

// Whitelist del backend: code, name, native_name, enabled.
const SORT_OPTIONS = [
  { id: "code", label: "Código" },
  { id: "name", label: "Nombre" },
  { id: "native_name", label: "Nombre nativo" },
  { id: "enabled", label: "Habilitado" },
];

const ORDER_OPTIONS = [
  { id: "asc", label: "Ascendente" },
  { id: "desc", label: "Descendente" },
];

/** BCP-47 restringido: 'es', 'es-CL', 'en-US' (misma regex del backend). */
const CODE_RE = /^[a-z]{2,3}(-[A-Z]{2})?$/;

export default function LanguagesPage() {
  const { isReady, isSuperuser } = useAuth();
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [active, setActive] = useState("");
  const [sortBy, setSortBy] = useState("code");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<CatalogLanguage | null>(null);
  const [creating, setCreating] = useState(false);

  const filters: CatalogListFilters = {
    q: debouncedQ || undefined,
    active: active || undefined,
    sort_by: sortBy,
    order,
    page,
    page_size: pageSize,
  };
  const query = useQuery({
    queryKey: catk.languages(filters),
    queryFn: () => listLanguages(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Idiomas"
          description="Catálogo de idiomas soportados (preferred_language)."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Idiomas"
        description="Catálogo de idiomas; alimenta preferred_language y los textos i18n."
        onNew={() => setCreating(true)}
        newLabel="Nuevo idioma"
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
              setSortBy(v);
              resetPage();
            }}
            options={SORT_OPTIONS}
            placeholder="Código"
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
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Nombre nativo</TableHead>
              <TableHead>Idioma LLM</TableHead>
              <TableHead>RTL</TableHead>
              <TableHead>Habilitado</TableHead>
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
            {rows.map((l) => (
              <TableRow key={l.code}>
                <TableCell className="font-mono">{l.code}</TableCell>
                <TableCell className="font-medium">{l.name}</TableCell>
                <TableCell>{l.native_name}</TableCell>
                <TableCell>{l.llm_language}</TableCell>
                <TableCell>
                  <BoolCell value={l.rtl} />
                </TableCell>
                <TableCell>
                  <BoolCell value={l.enabled} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(l)}
                    aria-label="Editar"
                  >
                    <Pencil />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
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
        <LanguageDialog mode="create" onClose={() => setCreating(false)} />
      )}
      {editing && (
        <LanguageDialog
          mode="edit"
          language={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

interface FormState {
  code: string;
  name: string;
  native_name: string;
  llm_language: string;
  rtl: boolean;
  enabled: boolean;
}

function toForm(l?: CatalogLanguage): FormState {
  return {
    code: l?.code ?? "",
    name: l?.name ?? "",
    native_name: l?.native_name ?? "",
    llm_language: l?.llm_language ?? "",
    rtl: l?.rtl ?? false,
    enabled: l?.enabled ?? true,
  };
}

function LanguageDialog({
  mode,
  language,
  onClose,
}: {
  mode: "create" | "edit";
  language?: CatalogLanguage;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toForm(language));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // users_count: cuántos usuarios referencian este idioma hoy.
  const detail = useQuery({
    queryKey: catk.language(language?.code ?? ""),
    queryFn: () => getLanguage(language!.code),
    enabled: mode === "edit",
  });

  const mutation = useMutation({
    mutationFn: async () => {
      if (
        !form.name.trim() ||
        !form.native_name.trim() ||
        !form.llm_language.trim()
      ) {
        throw new Error(
          "Nombre, nombre nativo e idioma LLM son obligatorios."
        );
      }

      if (mode === "create") {
        const code = form.code.trim();
        if (!CODE_RE.test(code)) {
          throw new Error(
            "El código debe ser BCP-47: 2–3 letras minúsculas, opcional '-XX' (ej: es, es-CL, en-US)."
          );
        }
        return createLanguage({
          code,
          name: form.name.trim(),
          native_name: form.native_name.trim(),
          llm_language: form.llm_language.trim(),
          rtl: form.rtl,
          enabled: form.enabled,
        });
      }

      // `code` no es editable; PATCH solo con campos modificados.
      const body: Partial<CatalogLanguage> = {};
      if (form.name.trim() !== language!.name) body.name = form.name.trim();
      if (form.native_name.trim() !== language!.native_name)
        body.native_name = form.native_name.trim();
      if (form.llm_language.trim() !== language!.llm_language)
        body.llm_language = form.llm_language.trim();
      if (form.rtl !== language!.rtl) body.rtl = form.rtl;
      if (form.enabled !== language!.enabled) body.enabled = form.enabled;
      if (Object.keys(body).length === 0) return language!;
      return updateLanguage(language!.code, body);
    },
    onSuccess: () => {
      toast.success(
        mode === "create" ? "Idioma creado." : "Idioma actualizado."
      );
      qc.invalidateQueries({ queryKey: ["catalog-languages"] });
      qc.invalidateQueries({ queryKey: ["catalog-language"] });
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Error al guardar.");
    },
  });

  return (
    <Dialog open onOpenChange={(o: boolean) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Nuevo idioma" : `Editar ${language!.code}`}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <Field label="Código (BCP-47) *" htmlFor="code">
            <Input
              id="code"
              value={form.code}
              onChange={(e) => set("code", e.target.value)}
              placeholder="es-CL"
              disabled={mode === "edit"}
              className="font-mono"
            />
          </Field>
          <Field label="Nombre *" htmlFor="name">
            <Input
              id="name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Spanish (Chile)"
            />
          </Field>
          <Field label="Nombre nativo *" htmlFor="native_name">
            <Input
              id="native_name"
              value={form.native_name}
              onChange={(e) => set("native_name", e.target.value)}
              placeholder="Español (Chile)"
            />
          </Field>
          <Field label="Idioma LLM *" htmlFor="llm_language">
            <Input
              id="llm_language"
              value={form.llm_language}
              onChange={(e) => set("llm_language", e.target.value)}
              placeholder="Spanish"
            />
          </Field>
          <div className="sm:col-span-2 space-y-2">
            <ToggleRow
              label="RTL"
              hint="El idioma se escribe de derecha a izquierda."
              checked={form.rtl}
              onChange={(v: boolean) => set("rtl", v)}
            />
            <ToggleRow
              label="Habilitado"
              hint="Solo los idiomas habilitados se pueden asignar a usuarios."
              checked={form.enabled}
              onChange={(v: boolean) => set("enabled", v)}
            />
            {mode === "edit" && detail.data && (
              <p className="text-xs text-muted-foreground">
                En uso por {detail.data.users_count} usuario
                {detail.data.users_count === 1 ? "" : "s"}.
              </p>
            )}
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
