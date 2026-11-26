"use client";

// Mantenedor de property_tax_profiles: perfiles de IVA de alojamiento
// resueltos por el motor de reservas según especificidad (país → región →
// tipo de alojamiento), con `priority` como desempate (menor = más
// específico). La vigencia se cierra con effective_to, no con DELETE: el
// borrado físico deja property_pricing.tax_profile_id en NULL sin historial.

import { useState } from "react";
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
  DialogDescription,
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
  FieldError,
  ForbiddenPanel,
  InlineNotice,
  Pagination,
  ToggleRow,
} from "@/components/console/console-ui";
import { ApiError } from "@/lib/api";
import { catk, listNamedTypes } from "@/lib/catalogs";
import {
  useAdminArea1OptionsByCountryCode,
  useCountryOptions,
} from "@/lib/hooks";
import {
  createTaxProfile,
  deleteTaxProfile,
  getTaxProfile,
  listTaxProfiles,
  taxk,
  updateTaxProfile,
  type TaxProfileListFilters,
} from "@/lib/tax-profiles";
import { useAuth } from "@/lib/auth";
import { diffPatch, useDebounced } from "@/lib/form";
import type {
  NamedType,
  SortOrder,
  TaxProfile,
  TaxProfileConflictBody,
  TaxProfileCreate,
  TaxProfileEditable,
  TaxProfileOverlap,
  TaxProfileSaveResponse,
  TaxProfileSortField,
} from "@/lib/types";

// Idioma de la GUI: alimenta `?lang=` (accommodation_type_name) y la
// elección de display_name en los dropdowns de property-types.
const GUI_LANG = "es";

/** display_name de un NamedType en el idioma de la GUI (fallback: el code). */
function typeDisplayName(t: NamedType) {
  return (
    t.translations?.find((tr) => tr.language === GUI_LANG)?.display_name ??
    t.translations?.[0]?.display_name ??
    t.code
  );
}

// "Hoy" en hora local (el backend compara contra su propia fecha); el formato
// es el ISO de fecha que usan effective_from/effective_to.
function todayIso() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

type Vigencia = "vigente" | "vencido" | "programado";

function vigenciaOf(
  p: Pick<TaxProfile, "effective_from" | "effective_to">,
  today = todayIso()
): Vigencia {
  if (p.effective_from > today) return "programado";
  if (p.effective_to && p.effective_to < today) return "vencido";
  return "vigente";
}

function VigenciaBadge({ value }: { value: Vigencia }) {
  if (value === "vigente") return <Badge variant="success">Vigente</Badge>;
  if (value === "vencido") return <Badge variant="muted">Vencido</Badge>;
  return (
    <Badge
      variant="outline"
      className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
    >
      Programado
    </Badge>
  );
}

/** "2026-01-01" -> "01-01-2026" (date-only: nunca pasar por `new Date`). */
function fmtDateOnly(value: string | null | undefined) {
  if (!value) return null;
  const parts = value.slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : value;
}

const TAXED_LABELS: {
  key: "taxed_nights" | "taxed_cleaning" | "taxed_guest_fee" | "taxed_host_fee";
  short: string;
  full: string;
}[] = [
  { key: "taxed_nights", short: "noches", full: "Noches" },
  { key: "taxed_cleaning", short: "cleaning", full: "Cleaning fee" },
  { key: "taxed_guest_fee", short: "guest", full: "Guest fee" },
  { key: "taxed_host_fee", short: "host", full: "Host fee" },
];

/** Chips de los componentes del precio que tributan (atenuados los que no). */
function TaxedBadges({ profile }: { profile: TaxProfile }) {
  return (
    <div className="flex flex-wrap gap-1">
      {TAXED_LABELS.map((t) => (
        <Badge
          key={t.key}
          variant={profile[t.key] ? "secondary" : "outline"}
          className={profile[t.key] ? undefined : "opacity-50"}
          title={`${t.full}: ${profile[t.key] ? "tributa" : "no tributa"}`}
        >
          {t.short}
        </Badge>
      ))}
    </div>
  );
}

const VIGENTE_OPTIONS = [
  { id: "true", label: "Vigentes" },
  { id: "false", label: "No vigentes" },
];

const SORT_OPTIONS: { id: TaxProfileSortField; label: string }[] = [
  { id: "name", label: "Nombre" },
  { id: "country_code", label: "País" },
  { id: "priority", label: "Prioridad" },
  { id: "vat_rate_pct", label: "IVA %" },
  { id: "effective_from", label: "Vigencia desde" },
  { id: "created_at", label: "Creado" },
];

const ORDER_OPTIONS = [
  { id: "asc", label: "Ascendente" },
  { id: "desc", label: "Descendente" },
];

/** Options de tipos de alojamiento = catálogo property-types (enabled). */
function useAccommodationTypeOptions(enabled = true) {
  const filters = {
    active: true,
    sort_by: "sort_order" as const,
    order: "asc" as const,
    page_size: 200,
  };
  return useQuery({
    queryKey: catk.namedTypes("property-types", filters),
    queryFn: () =>
      listNamedTypes("property-types", filters).then((r) => r.items),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export default function TaxProfilesPage() {
  const { isReady, isSuperuser } = useAuth();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  // El filtro de país se guarda como iso_code_2 (lo que entiende el backend);
  // el `id` entero solo se deriva para poblar el selector de regiones.
  const [countryCode, setCountryCode] = useState("");
  const [area1Id, setArea1Id] = useState("");
  const [accommodationType, setAccommodationType] = useState("");
  const [vigente, setVigente] = useState("");
  // "" = sin sort_by: el backend ordena country_code ASC, priority ASC.
  const [sortBy, setSortBy] = useState<TaxProfileSortField | "">("");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [editing, setEditing] = useState<TaxProfile | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<TaxProfile | null>(null);

  const countries = useCountryOptions();
  // Las regiones se filtran directo por iso_code_2 (?country_code=): no hace
  // falta resolver el id entero del país.
  const areas1 = useAdminArea1OptionsByCountryCode(countryCode || undefined);
  const accommodationTypes = useAccommodationTypeOptions(isSuperuser);

  // admin_area_1_id va solo si parsea a entero (el BE ignora no-enteros).
  const area1Filter = Number(area1Id);
  const filters: TaxProfileListFilters = {
    q: debouncedQ || undefined,
    country_code: countryCode || undefined,
    admin_area_1_id:
      area1Id && Number.isInteger(area1Filter) ? area1Filter : undefined,
    accommodation_type: accommodationType || undefined,
    vigente: vigente || undefined,
    lang: GUI_LANG,
    sort_by: sortBy || undefined,
    order: sortBy ? order : undefined,
    page,
    page_size: pageSize,
  };
  const query = useQuery({
    queryKey: taxk.taxProfiles(filters),
    queryFn: () => listTaxProfiles(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);
  const today = todayIso();

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Perfiles de impuestos"
          description="Perfiles de IVA por país, región y tipo de alojamiento."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Perfiles de impuestos"
        description="Perfiles de IVA que el motor de reservas resuelve por especificidad: país → región → tipo de alojamiento; priority desempata (menor = más específico)."
        onNew={() => setCreating(true)}
        newLabel="Nuevo perfil"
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
              placeholder="Buscar por nombre…"
            />
          </Field>
        </div>
        <Field label="País">
          <FkSelect
            value={countryCode}
            onChange={(v: string) => {
              setCountryCode(v);
              setArea1Id("");
              resetPage();
            }}
            options={(countries.data ?? []).map((c) => ({
              id: c.iso_code_2,
              label: c.canonical_name,
            }))}
            allowAll
            loading={countries.isLoading}
            placeholder="Todos"
          />
        </Field>
        <Field label="Región">
          <FkSelect
            value={area1Id}
            onChange={(v: string) => {
              setArea1Id(v);
              resetPage();
            }}
            options={(areas1.data ?? []).map((a) => ({
              id: a.id,
              label: a.canonical_name,
            }))}
            allowAll
            disabled={!countryCode}
            loading={areas1.isLoading}
            placeholder={countryCode ? "Todas" : "Elige país"}
          />
        </Field>
        <Field label="Tipo de alojamiento">
          <FkSelect
            value={accommodationType}
            onChange={(v: string) => {
              setAccommodationType(v);
              resetPage();
            }}
            options={(accommodationTypes.data ?? []).map((t) => ({
              id: t.code,
              label: typeDisplayName(t),
            }))}
            allowAll
            loading={accommodationTypes.isLoading}
            placeholder="Todos"
          />
        </Field>
        <Field label="Vigencia">
          <FkSelect
            value={vigente}
            onChange={(v: string) => {
              setVigente(v);
              resetPage();
            }}
            options={VIGENTE_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Ordenar por">
          <FkSelect
            value={sortBy}
            onChange={(v: string) => {
              setSortBy(v as TaxProfileSortField | "");
              resetPage();
            }}
            options={SORT_OPTIONS}
            allowAll
            allLabel="Especificidad (país → prioridad)"
            placeholder="Especificidad"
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
            disabled={!sortBy}
            placeholder="Ascendente"
          />
        </Field>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>País</TableHead>
              <TableHead>Región</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Prioridad</TableHead>
              <TableHead>IVA</TableHead>
              <TableHead>Tributa</TableHead>
              <TableHead>Vigencia</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={9}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell>
                  {p.country_name ?? p.country_code}
                  <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                    {p.country_code}
                  </span>
                </TableCell>
                <TableCell>
                  {p.admin_area_1_name ? (
                    <>
                      {p.admin_area_1_name}
                      {p.admin_area_1_code && (
                        <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                          {p.admin_area_1_code}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      Todo el país
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  {p.accommodation_type ? (
                    <Badge variant="secondary">
                      {p.accommodation_type_name ?? p.accommodation_type}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">Todos</span>
                  )}
                </TableCell>
                <TableCell className="font-mono text-sm">
                  {p.priority}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {p.vat_rate_pct} %
                </TableCell>
                <TableCell>
                  <TaxedBadges profile={p} />
                </TableCell>
                <TableCell>
                  <VigenciaBadge value={vigenciaOf(p, today)} />
                  <div className="mt-0.5 whitespace-nowrap text-xs text-muted-foreground">
                    {fmtDateOnly(p.effective_from)} →{" "}
                    {fmtDateOnly(p.effective_to) ?? "abierta"}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(p)}
                    aria-label={`Editar ${p.name}`}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleting(p)}
                    aria-label={`Eliminar ${p.name}`}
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
        onPageSizeChange={(s: number) => {
          setPageSize(s);
          resetPage();
        }}
        isFetching={query.isFetching && !query.isLoading}
      />

      {creating && (
        <TaxProfileDialog mode="create" onClose={() => setCreating(false)} />
      )}
      {editing && (
        <TaxProfileDialog
          mode="edit"
          item={editing}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <DeleteTaxProfileDialog
          item={deleting}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dialog crear/editar. El PATCH admite solo las claves de TaxProfileEditable
// (nada de id/created_at/*_name), así que se construye con diffPatch() sobre
// los valores finales. Al cambiar de país se limpia la región: el backend
// re-valida el par país↔región con los valores finales y rechazaría una
// región que no pertenece al nuevo país.
// ---------------------------------------------------------------------------
function toEditable(p: TaxProfile): TaxProfileEditable {
  return {
    name: p.name,
    country_code: p.country_code,
    admin_area_1_id: p.admin_area_1_id,
    accommodation_type: p.accommodation_type,
    priority: p.priority,
    vat_rate_pct: p.vat_rate_pct,
    taxed_nights: p.taxed_nights,
    taxed_cleaning: p.taxed_cleaning,
    taxed_guest_fee: p.taxed_guest_fee,
    taxed_host_fee: p.taxed_host_fee,
    effective_from: p.effective_from,
    effective_to: p.effective_to,
  };
}

function TaxProfileDialog({
  mode,
  item,
  onClose,
}: {
  mode: "create" | "edit";
  item?: TaxProfile;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { isSuperuser } = useAuth();

  const [name, setName] = useState(item?.name ?? "");
  const [countryCode, setCountryCode] = useState(item?.country_code ?? "");
  const [area1Id, setArea1Id] = useState(
    item?.admin_area_1_id != null ? String(item.admin_area_1_id) : ""
  );
  const [accommodationType, setAccommodationType] = useState(
    item?.accommodation_type ?? ""
  );
  const [priority, setPriority] = useState(String(item?.priority ?? 100));
  const [vatRate, setVatRate] = useState(
    item?.vat_rate_pct != null ? String(item.vat_rate_pct) : ""
  );
  const [taxedNights, setTaxedNights] = useState(item?.taxed_nights ?? true);
  const [taxedCleaning, setTaxedCleaning] = useState(
    item?.taxed_cleaning ?? true
  );
  const [taxedGuestFee, setTaxedGuestFee] = useState(
    item?.taxed_guest_fee ?? true
  );
  const [taxedHostFee, setTaxedHostFee] = useState(
    item?.taxed_host_fee ?? true
  );
  const [effectiveFrom, setEffectiveFrom] = useState(
    item?.effective_from ?? todayIso()
  );
  const [effectiveTo, setEffectiveTo] = useState(item?.effective_to ?? "");

  const countries = useCountryOptions();
  // El selector de regiones filtra directo por iso_code_2 (?country_code=).
  const areas1 = useAdminArea1OptionsByCountryCode(countryCode || undefined);
  const accommodationTypes = useAccommodationTypeOptions(isSuperuser);

  // Detalle solo para mostrar usage_count y overlaps en modo edición.
  const detail = useQuery({
    queryKey: taxk.taxProfile(item?.id ?? "", GUI_LANG),
    queryFn: () => getTaxProfile(item!.id, GUI_LANG),
    enabled: mode === "edit" && Boolean(item),
  });

  // 409 "Vigencia ambigua": mismos alcance + ventana solapada + igual
  // priority. Se muestra dentro del dialog para ajustar prioridad/fechas.
  const [conflict, setConflict] = useState<{
    message: string;
    conflicts: TaxProfileOverlap[];
  } | null>(null);

  const invalidate = () =>
    void qc.invalidateQueries({ queryKey: ["tax-profiles"] });

  const saveMut = useMutation({
    mutationFn: async (): Promise<TaxProfileSaveResponse> => {
      const trimmedName = name.trim();
      if (!trimmedName) throw new Error("El nombre es obligatorio.");
      if (!countryCode) throw new Error("Selecciona un país.");
      const vat = Number(vatRate.replace(",", "."));
      if (vatRate.trim() === "" || !Number.isFinite(vat)) {
        throw new Error("El IVA (%) debe ser un número.");
      }
      const pri = priority.trim() === "" ? 100 : Number(priority);
      if (!Number.isInteger(pri)) {
        throw new Error("La prioridad debe ser un entero (menor = más específico).");
      }
      const effTo = effectiveTo || null;
      if (effectiveFrom && effTo && effTo < effectiveFrom) {
        throw new Error(
          "La vigencia hasta no puede ser anterior a la vigencia desde."
        );
      }
      const area1 = area1Id ? Number(area1Id) : null;
      const accType = accommodationType || null;

      if (mode === "create") {
        const body: TaxProfileCreate = {
          name: trimmedName,
          country_code: countryCode,
          admin_area_1_id: area1,
          accommodation_type: accType,
          priority: pri,
          vat_rate_pct: vat,
          taxed_nights: taxedNights,
          taxed_cleaning: taxedCleaning,
          taxed_guest_fee: taxedGuestFee,
          taxed_host_fee: taxedHostFee,
          effective_to: effTo,
        };
        // El input viene prellenado con hoy; si el usuario lo vacía se omite
        // y el schema aplica su propio default (también hoy).
        if (effectiveFrom) body.effective_from = effectiveFrom;
        return createTaxProfile(body);
      }

      const next: TaxProfileEditable = {
        name: trimmedName,
        country_code: countryCode,
        admin_area_1_id: area1,
        accommodation_type: accType,
        priority: pri,
        vat_rate_pct: vat,
        taxed_nights: taxedNights,
        taxed_cleaning: taxedCleaning,
        taxed_guest_fee: taxedGuestFee,
        taxed_host_fee: taxedHostFee,
        effective_from: effectiveFrom,
        effective_to: effTo,
      };
      if (!next.effective_from) {
        throw new Error("La vigencia desde es obligatoria.");
      }
      const patch = diffPatch(toEditable(item!), next);
      if (Object.keys(patch).length === 0) return item!;
      return updateTaxProfile(item!.id, patch);
    },
    onMutate: () => setConflict(null),
    onSuccess: (res) => {
      if (mode === "edit" && res === item) {
        toast.info("No hay cambios que guardar.");
        onClose();
        return;
      }
      toast.success(
        mode === "create" ? "Perfil creado." : `"${res.name}" actualizado.`
      );
      // Solapes con distinta priority son válidos (los desempata la
      // resolución), pero el admin debe saber que coexisten en la ventana.
      if (res.overlaps?.length) {
        toast.info(
          `Vigencia solapada con ${res.overlaps.length} perfil(es) de ` +
            `distinta prioridad: ${res.overlaps
              .map((o) => `"${o.name}" (prio ${o.priority})`)
              .join(", ")}.`
        );
      }
      invalidate();
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        const body = err.body as TaxProfileConflictBody | null;
        if (body?.conflicts?.length) {
          setConflict({ message: err.message, conflicts: body.conflicts });
          return;
        }
      }
      toast.error(err instanceof Error ? err.message : "Error al guardar.");
    },
  });

  const usageCount = detail.data?.usage_count;
  const overlaps = detail.data?.overlaps ?? [];

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Nuevo perfil de impuesto" : `Editar ${item!.name}`}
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
                Un perfil referenciado por property_pricing no conviene
                borrarlo: para retirarlo de la resolución cierra su vigencia
                (hasta ayer/una fecha pasada).
              </InlineNotice>
              {typeof usageCount === "number" && (
                <InlineNotice tone={usageCount > 0 ? "warning" : "info"}>
                  Referenciado por {usageCount}{" "}
                  {usageCount === 1 ? "precio" : "precios"} de propiedades.
                </InlineNotice>
              )}
              {overlaps.length > 0 && (
                <InlineNotice tone="warning">
                  Vigencia solapada con{" "}
                  {overlaps.length === 1 ? "otro perfil" : `${overlaps.length} perfiles`}{" "}
                  del mismo alcance (se resuelven por prioridad):{" "}
                  {overlaps
                    .map(
                      (o) =>
                        `"${o.name}" (prio ${o.priority}, ` +
                        `${fmtDateOnly(o.effective_from)} → ` +
                        `${fmtDateOnly(o.effective_to) ?? "abierta"})`
                    )
                    .join("; ")}
                  .
                </InlineNotice>
              )}
            </div>
          )}

          <div className="sm:col-span-2">
            <Field label="Nombre *" htmlFor="tp-name">
              <Input
                id="tp-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="IVA Chile 19%"
              />
            </Field>
          </div>
          <Field label="País *">
            <FkSelect
              value={countryCode}
              onChange={(v: string) => {
                setCountryCode(v);
                // La región guardada pertenece al país anterior: limpiarla
                // evita el 400 "la región no pertenece al país".
                setArea1Id("");
              }}
              options={(countries.data ?? []).map((c) => ({
                id: c.iso_code_2,
                label: c.canonical_name,
              }))}
              valueLabel={item?.country_name ?? item?.country_code}
              loading={countries.isLoading}
              placeholder="Selecciona país"
            />
          </Field>
          <Field label="Región (admin area 1)">
            <FkSelect
              value={area1Id}
              onChange={setArea1Id}
              options={(areas1.data ?? []).map((a) => ({
                id: a.id,
                label: a.code
                  ? `${a.canonical_name} (${a.code})`
                  : a.canonical_name,
              }))}
              valueLabel={item?.admin_area_1_name ?? undefined}
              allowAll
              allLabel="Todo el país"
              disabled={!countryCode}
              loading={areas1.isLoading}
              placeholder={countryCode ? "Todo el país" : "Elige país"}
            />
          </Field>
          <Field label="Tipo de alojamiento">
            <FkSelect
              value={accommodationType}
              onChange={setAccommodationType}
              options={(accommodationTypes.data ?? []).map((t) => ({
                id: t.code,
                label: typeDisplayName(t),
              }))}
              valueLabel={
                item?.accommodation_type
                  ? (item.accommodation_type_name ?? item.accommodation_type)
                  : undefined
              }
              allowAll
              allLabel="Todos los tipos"
              loading={accommodationTypes.isLoading}
              placeholder="Todos los tipos"
            />
          </Field>
          <Field label="Prioridad" htmlFor="tp-priority">
            <Input
              id="tp-priority"
              type="number"
              step={1}
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              Menor = más específico; gana en la resolución. Default 100.
            </p>
          </Field>
          <Field label="IVA % *" htmlFor="tp-vat">
            <Input
              id="tp-vat"
              value={vatRate}
              onChange={(e) => setVatRate(e.target.value)}
              inputMode="decimal"
              placeholder="19"
              className="font-mono"
            />
          </Field>
          <Field label="Vigente desde" htmlFor="tp-from">
            <Input
              id="tp-from"
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
            />
          </Field>
          <Field label="Vigente hasta" htmlFor="tp-to">
            <Input
              id="tp-to"
              type="date"
              value={effectiveTo}
              onChange={(e) => setEffectiveTo(e.target.value)}
              min={effectiveFrom || undefined}
            />
            <p className="text-xs text-muted-foreground">
              Vacío = vigencia abierta.
            </p>
          </Field>

          <div className="sm:col-span-2">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
              Componentes del precio que tributan
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <ToggleRow
                label="Noches"
                checked={taxedNights}
                onChange={setTaxedNights}
              />
              <ToggleRow
                label="Cleaning fee"
                checked={taxedCleaning}
                onChange={setTaxedCleaning}
              />
              <ToggleRow
                label="Guest fee"
                checked={taxedGuestFee}
                onChange={setTaxedGuestFee}
              />
              <ToggleRow
                label="Host fee"
                checked={taxedHostFee}
                onChange={setTaxedHostFee}
              />
            </div>
          </div>

          {conflict && (
            <div className="space-y-1.5 sm:col-span-2">
              <InlineNotice tone="warning">{conflict.message}</InlineNotice>
              <ul className="list-disc pl-5 text-xs text-muted-foreground">
                {conflict.conflicts.map((c) => (
                  <li key={c.id}>
                    {c.name} — prioridad {c.priority} —{" "}
                    {fmtDateOnly(c.effective_from)} →{" "}
                    {fmtDateOnly(c.effective_to) ?? "abierta"}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                Cambia la prioridad o ajusta las fechas de vigencia para
                resolver el empate.
              </p>
            </div>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Dialog de borrado: primero consulta el detalle para conocer usage_count.
// Si el perfil está vigente, la acción primaria es "Cerrar vigencia"
// (PATCH effective_to = hoy); el DELETE físico queda como secundaria
// peligrosa — deja property_pricing.tax_profile_id en NULL sin historial.
// ---------------------------------------------------------------------------
function DeleteTaxProfileDialog({
  item,
  onClose,
}: {
  item: TaxProfile;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: taxk.taxProfile(item.id, GUI_LANG),
    queryFn: () => getTaxProfile(item.id, GUI_LANG),
  });
  const usageCount = detail.data?.usage_count ?? 0;
  const vigencia = vigenciaOf(item);
  const canClose = vigencia === "vigente";

  const invalidate = () =>
    void qc.invalidateQueries({ queryKey: ["tax-profiles"] });

  const closeMut = useMutation({
    mutationFn: () =>
      updateTaxProfile(item.id, { effective_to: todayIso() }),
    onSuccess: () => {
      toast.success(`"${item.name}" quedó con vigencia cerrada a hoy.`);
      invalidate();
      onClose();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo cerrar la vigencia."
      ),
  });

  const delMut = useMutation({
    mutationFn: () => deleteTaxProfile(item.id),
    onSuccess: () => {
      toast.success(`"${item.name}" eliminado.`);
      invalidate();
      onClose();
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo eliminar."
      ),
  });

  const pending = closeMut.isPending || delMut.isPending;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar {item.name}</DialogTitle>
          <DialogDescription>
            {detail.isLoading ? (
              "Consultando referencias…"
            ) : detail.error ? (
              "No se pudo consultar el detalle del perfil."
            ) : usageCount > 0 ? (
              <>
                {usageCount}{" "}
                {usageCount === 1 ? "precio de propiedad" : "precios de propiedades"}{" "}
                referencian este perfil; eliminarlo deja{" "}
                <code>tax_profile_id</code> en NULL sin historial.
              </>
            ) : vigencia === "vigente" ? (
              "El perfil está vigente: se recomienda cerrar su vigencia en lugar de eliminarlo."
            ) : (
              "Esta acción no se puede deshacer."
            )}
          </DialogDescription>
        </DialogHeader>
        {detail.error && (
          <FieldError
            message={
              detail.error instanceof Error
                ? detail.error.message
                : "Error al consultar el detalle."
            }
          />
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          {canClose ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="border-destructive/50 text-destructive hover:bg-destructive/10"
                disabled={pending || detail.isLoading}
                onClick={() => delMut.mutate()}
              >
                {delMut.isPending && <Loader2 className="animate-spin" />}
                Eliminar definitivamente
              </Button>
              <Button
                type="button"
                disabled={pending || detail.isLoading}
                onClick={() => closeMut.mutate()}
              >
                {closeMut.isPending && <Loader2 className="animate-spin" />}
                Cerrar vigencia
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="destructive"
              disabled={pending || detail.isLoading}
              onClick={() => delMut.mutate()}
            >
              {delMut.isPending && <Loader2 className="animate-spin" />}
              Eliminar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
