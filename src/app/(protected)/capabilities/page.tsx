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
  BoolCell,
  DateText,
  ForbiddenPanel,
  InlineNotice,
  Pagination,
  ToggleRow,
} from "@/components/console/console-ui";
import {
  catk,
  createCapability,
  getCapability,
  listCapabilities,
  updateCapability,
  type CatalogListFilters,
} from "@/lib/catalogs";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type { SortOrder, UserCapability } from "@/lib/types";

const ACTIVE_OPTIONS = [
  { id: "true", label: "Activas" },
  { id: "false", label: "Inactivas" },
];

// Whitelist del backend: code, name, is_active, created_at.
const SORT_OPTIONS = [
  { id: "code", label: "Código" },
  { id: "name", label: "Nombre" },
  { id: "is_active", label: "Activa" },
  { id: "created_at", label: "Creada" },
];

const ORDER_OPTIONS = [
  { id: "asc", label: "Ascendente" },
  { id: "desc", label: "Descendente" },
];

/** Mayúsculas/dígitos/_ (misma regex del backend). */
const CODE_RE = /^[A-Z][A-Z0-9_]{0,49}$/;

export default function CapabilitiesPage() {
  const { isReady, isSuperuser } = useAuth();
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [active, setActive] = useState("");
  const [sortBy, setSortBy] = useState("code");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<UserCapability | null>(null);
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
    queryKey: catk.capabilities(filters),
    queryFn: () => listCapabilities(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Capabilities"
          description="Catálogo de capabilities asignables a usuarios."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Capabilities"
        description="Catálogo de capabilities; users.capabilities guarda sus codes."
        onNew={() => setCreating(true)}
        newLabel="Nueva capability"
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
            placeholder="Todas"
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
              <TableHead>ID</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Activa</TableHead>
              <TableHead>Actualizada</TableHead>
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
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {c.id}
                </TableCell>
                <TableCell className="font-mono">{c.code}</TableCell>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="max-w-[20rem]">
                  <span
                    className="block truncate text-sm text-muted-foreground"
                    title={c.description ?? undefined}
                  >
                    {c.description ?? "—"}
                  </span>
                </TableCell>
                <TableCell>
                  <BoolCell value={c.is_active} />
                </TableCell>
                <TableCell>
                  <DateText value={c.updated_at} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(c)}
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
        <CapabilityDialog mode="create" onClose={() => setCreating(false)} />
      )}
      {editing && (
        <CapabilityDialog
          mode="edit"
          capability={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

interface FormState {
  code: string;
  name: string;
  description: string;
  is_active: boolean;
}

function toForm(c?: UserCapability): FormState {
  return {
    code: c?.code ?? "",
    name: c?.name ?? "",
    description: c?.description ?? "",
    is_active: c?.is_active ?? true,
  };
}

function CapabilityDialog({
  mode,
  capability,
  onClose,
}: {
  mode: "create" | "edit";
  capability?: UserCapability;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toForm(capability));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // users_count: usuarios que llevan este code en users.capabilities.
  const detail = useQuery({
    queryKey: catk.capability(capability?.code ?? ""),
    queryFn: () => getCapability(capability!.code),
    enabled: mode === "edit",
  });

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) {
        throw new Error("El nombre es obligatorio.");
      }

      if (mode === "create") {
        const code = form.code.trim().toUpperCase();
        if (!CODE_RE.test(code)) {
          throw new Error(
            "El código debe ser mayúsculas, dígitos y '_' iniciando con letra (ej: CAN_HOST)."
          );
        }
        return createCapability({
          code,
          name: form.name.trim(),
          description: form.description.trim() || null,
          is_active: form.is_active,
        });
      }

      // `code` no es editable: renombrar dejaría codes huérfanos en
      // users.capabilities. El flujo es desactivar y crear uno nuevo.
      const body: Partial<UserCapability> = {};
      if (form.name.trim() !== capability!.name)
        body.name = form.name.trim();
      const nextDesc = form.description.trim() || null;
      if (nextDesc !== (capability!.description ?? null))
        body.description = nextDesc;
      if (form.is_active !== capability!.is_active)
        body.is_active = form.is_active;
      if (Object.keys(body).length === 0) return capability!;
      return updateCapability(capability!.code, body);
    },
    onSuccess: () => {
      toast.success(
        mode === "create" ? "Capability creada." : "Capability actualizada."
      );
      qc.invalidateQueries({ queryKey: ["catalog-capabilities"] });
      qc.invalidateQueries({ queryKey: ["catalog-capability"] });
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
            {mode === "create"
              ? "Nueva capability"
              : `Editar ${capability!.code}`}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          {mode === "edit" && (
            <div className="sm:col-span-2">
              <InlineNotice tone="warning">
                El código no se puede renombrar: quedaría huérfano en
                users.capabilities. Para cambiarlo, desactiva esta y crea una
                nueva.
              </InlineNotice>
            </div>
          )}
          <Field label="Código *" htmlFor="code">
            <Input
              id="code"
              value={form.code}
              onChange={(e) => set("code", e.target.value)}
              placeholder="CAN_HOST"
              disabled={mode === "edit"}
              className="font-mono"
            />
          </Field>
          <Field label="Nombre *" htmlFor="name">
            <Input
              id="name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Puede publicar alojamientos"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Descripción" htmlFor="description">
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Qué habilita esta capability…"
              />
            </Field>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <ToggleRow
              label="Activa"
              hint="Solo las capabilities activas se pueden asignar a usuarios."
              checked={form.is_active}
              onChange={(v: boolean) => set("is_active", v)}
            />
            {mode === "edit" && detail.data && (
              <p className="text-xs text-muted-foreground">
                Asignada a {detail.data.users_count} usuario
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
