"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Loader2,
  Pencil,
  Trash2,
} from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  ForbiddenPanel,
  InlineNotice,
  Pagination,
} from "@/components/console/console-ui";
import {
  createMacroLocationRule,
  deleteMacroLocationRule,
  listMacroLocationRules,
  listMacroLocationSummaries,
  qk,
  updateMacroLocationRule,
} from "@/lib/geo";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type {
  GeoMacroLocationRule,
  GeoMacroRulePatch,
  GeoMacroSummary,
  MacroRuleSortField,
  SortOrder,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Client-side mirror of the backend write normalizers, applied before send so
// diffs/renames don't surprise: alias -> trim + lowercase + collapsed spaces;
// macro -> same but spaces/hyphens fold to "_"; country/admin1/semantic_label
// -> trim only (case is preserved: 'Chile', '*').
// ---------------------------------------------------------------------------
const collapseSpaces = (v: string) => v.trim().replace(/\s+/g, " ");
const normAlias = (v: string) => collapseSpaces(v).toLowerCase();
const normMacro = (v: string) =>
  collapseSpaces(v)
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

function useInvalidateMacroRules() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["geo-macro-rules"] });
    qc.invalidateQueries({ queryKey: ["geo-macro-summaries"] });
  };
}

/** Sortable column header: clicking toggles asc/desc for its field. */
function SortHead({
  field,
  sortBy,
  order,
  onSort,
  children,
}: {
  field: MacroRuleSortField;
  sortBy: MacroRuleSortField;
  order: SortOrder;
  onSort: (field: MacroRuleSortField) => void;
  children: React.ReactNode;
}) {
  return (
    <TableHead>
      <button
        type="button"
        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
        onClick={() => onSort(field)}
      >
        {children}
        {sortBy === field &&
          (order === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          ))}
      </button>
    </TableHead>
  );
}

export default function MacroLocationRulesPage() {
  const { isReady, isSuperuser } = useAuth();
  const [tab, setTab] = useState<"aliases" | "macros">("aliases");
  const [creating, setCreating] = useState(false);

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Reglas de macro ubicaciones"
          description="Mapeo location_alias → macro_location."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Reglas de macro ubicaciones"
        description="Mapeo location_alias → macro_location, particionado por (country, admin1). Las macros alimentan properties.macro_locations como filtro de búsqueda."
        onNew={() => setCreating(true)}
        newLabel="Nueva regla"
      />

      <div className="mb-4">
        <InlineNotice>
          El backend cachea estas reglas: los cambios pueden tardar hasta ~24 h
          en reflejarse en el buscador.
        </InlineNotice>
      </div>

      <div className="mb-4 flex gap-2">
        <Button
          variant={tab === "aliases" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("aliases")}
        >
          Aliases
        </Button>
        <Button
          variant={tab === "macros" ? "default" : "outline"}
          size="sm"
          onClick={() => setTab("macros")}
        >
          Macros
        </Button>
      </div>

      {tab === "aliases" ? <AliasesTab /> : <MacrosTab />}

      {creating && (
        <RuleDialog mode="create" onClose={() => setCreating(false)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tab "Aliases": paginated table of the raw rules with filters + row actions.
// ---------------------------------------------------------------------------
function AliasesTab() {
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [country, setCountry] = useState("");
  const debouncedCountry = useDebounced(country);
  const [admin1, setAdmin1] = useState("");
  const debouncedAdmin1 = useDebounced(admin1);
  const [macro, setMacro] = useState("");
  const debouncedMacro = useDebounced(macro);
  const [sortBy, setSortBy] =
    useState<MacroRuleSortField>("macro_location");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<GeoMacroLocationRule | null>(null);
  const [deleting, setDeleting] = useState<GeoMacroLocationRule | null>(null);

  const filters = {
    country: debouncedCountry || undefined,
    admin1: debouncedAdmin1 || undefined,
    macro_location: debouncedMacro || undefined,
    q: debouncedQ || undefined,
    sort_by: sortBy,
    order,
    page,
    page_size: pageSize,
  };
  const query = useQuery({
    queryKey: qk.macroRules(filters),
    queryFn: () => listMacroLocationRules(filters),
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  const toggleSort = (field: MacroRuleSortField) => {
    if (sortBy === field) {
      setOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setOrder("asc");
    }
    resetPage();
  };

  return (
    <div>
      <FilterBar>
        <div className="sm:col-span-2">
          <Field label="Búsqueda">
            <SearchInput
              value={q}
              onChange={(v) => {
                setQ(v);
                resetPage();
              }}
              placeholder="Macro, alias o semantic label…"
            />
          </Field>
        </div>
        <Field label="País" htmlFor="f-country">
          <Input
            id="f-country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              resetPage();
            }}
            placeholder="Chile"
          />
        </Field>
        <Field label="Admin 1" htmlFor="f-admin1">
          <Input
            id="f-admin1"
            value={admin1}
            onChange={(e) => {
              setAdmin1(e.target.value);
              resetPage();
            }}
            placeholder="*"
            className="font-mono"
          />
        </Field>
        <Field label="Macro ubicación" htmlFor="f-macro">
          <Input
            id="f-macro"
            value={macro}
            onChange={(e) => {
              setMacro(e.target.value);
              resetPage();
            }}
            placeholder="valle_del_elqui"
            className="font-mono"
          />
        </Field>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead
                field="macro_location"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Macro ubicación
              </SortHead>
              <SortHead
                field="location_alias"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Alias
              </SortHead>
              <SortHead
                field="semantic_label"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Semantic label
              </SortHead>
              <SortHead
                field="country"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                País
              </SortHead>
              <SortHead
                field="admin1"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Admin 1
              </SortHead>
              <SortHead
                field="updated_at"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Actualizado
              </SortHead>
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
            {rows.map((r) => (
              <TableRow
                key={`${r.country}|${r.admin1}|${r.macro_location}|${r.location_alias}`}
              >
                <TableCell className="font-mono text-xs">
                  {r.macro_location}
                </TableCell>
                <TableCell className="font-medium">
                  {r.location_alias}
                </TableCell>
                <TableCell className="max-w-[16rem]">
                  <p
                    className="truncate text-sm"
                    title={r.semantic_label || undefined}
                  >
                    {r.semantic_label || "—"}
                  </p>
                </TableCell>
                <TableCell>{r.country}</TableCell>
                <TableCell className="font-mono text-xs">{r.admin1}</TableCell>
                <TableCell>
                  <DateText value={r.updated_at} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(r)}
                    aria-label="Editar"
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleting(r)}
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

      <Pagination
        page={query.data?.page ?? page}
        pageSize={query.data?.page_size ?? pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={(s) => {
          setPageSize(s);
          resetPage();
        }}
        isFetching={query.isFetching && !query.isLoading}
      />

      {editing && (
        <RuleDialog
          mode="edit"
          rule={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteRuleDialog
          rule={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tab "Macros": unpaginated summary per macro with collapsible aliases.
// ---------------------------------------------------------------------------
function MacrosTab() {
  const [country, setCountry] = useState("");
  const debouncedCountry = useDebounced(country);
  const [admin1, setAdmin1] = useState("");
  const debouncedAdmin1 = useDebounced(admin1);

  const filters = {
    country: debouncedCountry || undefined,
    admin1: debouncedAdmin1 || undefined,
  };
  const query = useQuery({
    queryKey: qk.macroSummaries(filters),
    queryFn: () => listMacroLocationSummaries(filters),
  });

  const rows = query.data ?? [];

  return (
    <div>
      <FilterBar>
        <Field label="País" htmlFor="m-country">
          <Input
            id="m-country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Chile"
          />
        </Field>
        <Field label="Admin 1" htmlFor="m-admin1">
          <Input
            id="m-admin1"
            value={admin1}
            onChange={(e) => setAdmin1(e.target.value)}
            placeholder="*"
            className="font-mono"
          />
        </Field>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Macro ubicación</TableHead>
              <TableHead>Semantic label</TableHead>
              <TableHead>País</TableHead>
              <TableHead>Admin 1</TableHead>
              <TableHead>Aliases</TableHead>
              <TableHead>Propiedades</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={6}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((m) => (
              <MacroRow
                key={`${m.country}|${m.admin1}|${m.macro_location}`}
                macro={m}
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function MacroRow({ macro }: { macro: GeoMacroSummary }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <TableRow>
        <TableCell className="font-mono text-xs">
          {macro.macro_location}
        </TableCell>
        <TableCell className="max-w-[16rem]">
          <p
            className="truncate text-sm"
            title={macro.semantic_label || undefined}
          >
            {macro.semantic_label || "—"}
          </p>
        </TableCell>
        <TableCell>{macro.country}</TableCell>
        <TableCell className="font-mono text-xs">{macro.admin1}</TableCell>
        <TableCell>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setOpen((v) => !v)}
            disabled={macro.aliases.length === 0}
          >
            {open ? <ChevronDown /> : <ChevronRight />}
            {macro.aliases.length}
          </Button>
        </TableCell>
        <TableCell>{macro.properties_count}</TableCell>
      </TableRow>
      {open && (
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/40">
            <div className="flex flex-wrap gap-1">
              {macro.aliases.map((a) => (
                <Badge key={a} variant="muted">
                  {a}
                </Badge>
              ))}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Create/edit dialog. In edit mode the PATCH addresses the row by its ORIGINAL
// tuple and sends only the fields that changed (PK fields included: that is
// how a rename is expressed).
// ---------------------------------------------------------------------------
interface RuleFormState {
  country: string;
  admin1: string;
  macro_location: string;
  location_alias: string;
  semantic_label: string;
}

function toForm(rule?: GeoMacroLocationRule): RuleFormState {
  return {
    country: rule?.country ?? "Chile",
    admin1: rule?.admin1 ?? "*",
    macro_location: rule?.macro_location ?? "",
    location_alias: rule?.location_alias ?? "",
    semantic_label: rule?.semantic_label ?? "",
  };
}

function RuleDialog({
  mode,
  rule,
  onClose,
}: {
  mode: "create" | "edit";
  rule?: GeoMacroLocationRule;
  onClose: () => void;
}) {
  const invalidate = useInvalidateMacroRules();
  const [form, setForm] = useState<RuleFormState>(() => toForm(rule));

  const set = <K extends keyof RuleFormState>(
    key: K,
    value: RuleFormState[K]
  ) => setForm((f) => ({ ...f, [key]: value }));

  const mutation = useMutation({
    mutationFn: async () => {
      const country = form.country.trim();
      const admin1 = form.admin1.trim();
      const macro_location = normMacro(form.macro_location);
      const location_alias = normAlias(form.location_alias);
      const semantic_label = form.semantic_label.trim();
      if (!country || !admin1) {
        throw new Error("País y Admin 1 son obligatorios.");
      }
      if (!macro_location || !location_alias || !semantic_label) {
        throw new Error(
          "Macro ubicación, alias y semantic label son obligatorios."
        );
      }

      if (mode === "create") {
        return createMacroLocationRule({
          country,
          admin1,
          macro_location,
          location_alias,
          semantic_label,
        });
      }

      const body: GeoMacroRulePatch = {};
      if (country !== rule!.country) body.country = country;
      if (admin1 !== rule!.admin1) body.admin1 = admin1;
      if (macro_location !== rule!.macro_location)
        body.macro_location = macro_location;
      if (location_alias !== rule!.location_alias)
        body.location_alias = location_alias;
      if (semantic_label !== rule!.semantic_label)
        body.semantic_label = semantic_label;
      if (Object.keys(body).length === 0) return null;
      return updateMacroLocationRule(rule!, body);
    },
    onSuccess: (res) => {
      if (res === null) {
        toast.info("No hay cambios que guardar.");
        onClose();
        return;
      }
      toast.success(
        mode === "create" ? "Regla creada." : "Regla actualizada."
      );
      const orphans =
        "orphaned_properties" in res ? res.orphaned_properties : 0;
      if (mode === "edit" && orphans) {
        toast.warning(
          `${orphans} propiedades quedaron referenciando "${rule!.macro_location}", que ya no tiene reglas.`
        );
      }
      invalidate();
      onClose();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "Error al guardar."
      ),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Nueva regla" : "Editar regla"}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <Field label="Macro ubicación *" htmlFor="r-macro">
            <Input
              id="r-macro"
              value={form.macro_location}
              onChange={(e) => set("macro_location", e.target.value)}
              placeholder="valle del elqui"
              className="font-mono"
            />
          </Field>
          <Field label="Location alias *" htmlFor="r-alias">
            <Input
              id="r-alias"
              value={form.location_alias}
              onChange={(e) => set("location_alias", e.target.value)}
              placeholder="Valle de Elqui"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Semantic label *" htmlFor="r-label">
              <Input
                id="r-label"
                value={form.semantic_label}
                onChange={(e) => set("semantic_label", e.target.value)}
                placeholder="Valle del Elqui"
              />
            </Field>
          </div>
          <Field label="País *" htmlFor="r-country">
            <Input
              id="r-country"
              value={form.country}
              onChange={(e) => set("country", e.target.value)}
              placeholder="Chile"
            />
          </Field>
          <Field label="Admin 1 *" htmlFor="r-admin1">
            <Input
              id="r-admin1"
              value={form.admin1}
              onChange={(e) => set("admin1", e.target.value)}
              placeholder="*"
              className="font-mono"
            />
          </Field>
          {mode === "edit" && (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Editar las claves (país, admin 1, macro, alias) renombra la PK de
              la fila. Si cambias la macro, las propiedades que referencian el
              nombre anterior quedan huérfanas.
            </p>
          )}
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
// Delete confirmation: warns about orphaned properties reported by the API.
// ---------------------------------------------------------------------------
function DeleteRuleDialog({
  rule,
  onClose,
}: {
  rule: GeoMacroLocationRule;
  onClose: () => void;
}) {
  const invalidate = useInvalidateMacroRules();

  const mutation = useMutation({
    mutationFn: () => deleteMacroLocationRule(rule),
    onSuccess: (res) => {
      toast.success(`Alias "${rule.location_alias}" eliminado.`);
      if (res.orphaned_properties > 0) {
        toast.warning(
          `${res.orphaned_properties} propiedades quedaron referenciando "${rule.macro_location}", que ya no tiene reglas.`
        );
      }
      invalidate();
      onClose();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo eliminar."
      ),
  });

  return (
    <ConfirmDialog
      title="Eliminar regla"
      description={
        <>
          Se eliminará el mapeo <code>{rule.location_alias}</code> →{" "}
          <code>{rule.macro_location}</code> en {rule.country} / {rule.admin1}.
          Si era el último alias de la macro, las propiedades que la
          referencian quedarán apuntando a una macro sin reglas.
        </>
      }
      confirmLabel="Eliminar"
      destructive
      pending={mutation.isPending}
      onConfirm={() => mutation.mutate()}
      onClose={onClose}
    />
  );
}
