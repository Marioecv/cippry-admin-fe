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
  createCurrency,
  getCurrency,
  listCurrencies,
  updateCurrency,
  type CatalogListFilters,
} from "@/lib/catalogs";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type { CatalogCurrency, SortOrder } from "@/lib/types";

const ACTIVE_OPTIONS = [
  { id: "true", label: "Habilitadas" },
  { id: "false", label: "Deshabilitadas" },
];

// Whitelist del backend: code, name, decimals, enabled.
const SORT_OPTIONS = [
  { id: "code", label: "Código" },
  { id: "name", label: "Nombre" },
  { id: "decimals", label: "Decimales" },
  { id: "enabled", label: "Habilitada" },
];

const ORDER_OPTIONS = [
  { id: "asc", label: "Ascendente" },
  { id: "desc", label: "Descendente" },
];

/** ISO 4217: 3 letras mayúsculas (misma regla del backend). */
const CODE_RE = /^[A-Z]{3}$/;

export default function CurrenciesPage() {
  const { isReady, isSuperuser } = useAuth();
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [active, setActive] = useState("");
  const [sortBy, setSortBy] = useState("code");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<CatalogCurrency | null>(null);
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
    queryKey: catk.currencies(filters),
    queryFn: () => listCurrencies(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Monedas"
          description="Catálogo de monedas ISO 4217 (preferred_currency)."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Monedas"
        description="Catálogo de monedas; alimenta preferred_currency y los precios."
        onNew={() => setCreating(true)}
        newLabel="Nueva moneda"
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
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Símbolo</TableHead>
              <TableHead>Decimales</TableHead>
              <TableHead>Habilitada</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={6}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((c) => (
              <TableRow key={c.code}>
                <TableCell className="font-mono">{c.code}</TableCell>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="font-mono">{c.symbol}</TableCell>
                <TableCell>{c.decimals}</TableCell>
                <TableCell>
                  <BoolCell value={c.enabled} />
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
        <CurrencyDialog mode="create" onClose={() => setCreating(false)} />
      )}
      {editing && (
        <CurrencyDialog
          mode="edit"
          currency={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

interface FormState {
  code: string;
  name: string;
  symbol: string;
  decimals: string;
  enabled: boolean;
}

function toForm(c?: CatalogCurrency): FormState {
  return {
    code: c?.code ?? "",
    name: c?.name ?? "",
    symbol: c?.symbol ?? "",
    decimals: c?.decimals === undefined ? "2" : String(c.decimals),
    enabled: c?.enabled ?? true,
  };
}

function CurrencyDialog({
  mode,
  currency,
  onClose,
}: {
  mode: "create" | "edit";
  currency?: CatalogCurrency;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toForm(currency));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // users_count: cuántos usuarios tienen esta moneda como preferida.
  const detail = useQuery({
    queryKey: catk.currency(currency?.code ?? ""),
    queryFn: () => getCurrency(currency!.code),
    enabled: mode === "edit",
  });

  const mutation = useMutation({
    mutationFn: async () => {
      if (!form.name.trim() || !form.symbol.trim()) {
        throw new Error("Nombre y símbolo son obligatorios.");
      }
      const decimals = Number(form.decimals);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 4) {
        throw new Error("Decimales debe ser un entero entre 0 y 4.");
      }

      if (mode === "create") {
        const code = form.code.trim().toUpperCase();
        if (!CODE_RE.test(code)) {
          throw new Error(
            "El código debe ser ISO 4217: 3 letras mayúsculas (ej: CLP, USD)."
          );
        }
        return createCurrency({
          code,
          name: form.name.trim(),
          symbol: form.symbol.trim(),
          decimals,
          enabled: form.enabled,
        });
      }

      // `code` no es editable; PATCH solo con campos modificados.
      const body: Partial<CatalogCurrency> = {};
      if (form.name.trim() !== currency!.name) body.name = form.name.trim();
      if (form.symbol.trim() !== currency!.symbol)
        body.symbol = form.symbol.trim();
      if (decimals !== currency!.decimals) body.decimals = decimals;
      if (form.enabled !== currency!.enabled) body.enabled = form.enabled;
      if (Object.keys(body).length === 0) return currency!;
      return updateCurrency(currency!.code, body);
    },
    onSuccess: () => {
      toast.success(
        mode === "create" ? "Moneda creada." : "Moneda actualizada."
      );
      qc.invalidateQueries({ queryKey: ["catalog-currencies"] });
      qc.invalidateQueries({ queryKey: ["catalog-currency"] });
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
            {mode === "create" ? "Nueva moneda" : `Editar ${currency!.code}`}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <Field label="Código (ISO 4217) *" htmlFor="code">
            <Input
              id="code"
              value={form.code}
              maxLength={3}
              onChange={(e) => set("code", e.target.value)}
              placeholder="CLP"
              disabled={mode === "edit"}
              className="font-mono"
            />
          </Field>
          <Field label="Nombre *" htmlFor="name">
            <Input
              id="name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              placeholder="Peso chileno"
            />
          </Field>
          <Field label="Símbolo *" htmlFor="symbol">
            <Input
              id="symbol"
              value={form.symbol}
              onChange={(e) => set("symbol", e.target.value)}
              placeholder="$"
            />
          </Field>
          <Field label="Decimales (0–4)" htmlFor="decimals">
            <Input
              id="decimals"
              value={form.decimals}
              inputMode="numeric"
              onChange={(e) => set("decimals", e.target.value)}
              placeholder="2"
            />
          </Field>
          <div className="sm:col-span-2 space-y-2">
            <ToggleRow
              label="Habilitada"
              hint="Solo las monedas habilitadas se pueden asignar a usuarios."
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
