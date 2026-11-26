"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye, Ghost, MapPinOff, X } from "lucide-react";

import { Button } from "@/components/ui/button";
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
  DateText,
  ForbiddenPanel,
  Pagination,
} from "@/components/console/console-ui";
import {
  DestinationGeoFields,
  DestinationSyncBadge,
  EMPTY_GEO_SELECTION,
  FaIconPreview,
  StructureChips,
  type GeoSelection,
} from "@/components/console/destination-ui";
import { CreateDestinationDialog } from "@/components/console/destination-dialogs";
import { ck, listDestinations } from "@/lib/console";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type { DestinationSortField, SortOrder } from "@/lib/types";

/** Sortable column header: clicking toggles asc/desc for its field. */
function SortHead({
  field,
  sortBy,
  order,
  onSort,
  children,
}: {
  field: DestinationSortField;
  sortBy: DestinationSortField;
  order: SortOrder;
  onSort: (field: DestinationSortField) => void;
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

export default function DestinationsPage() {
  const { isReady, isSuperuser } = useAuth();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [geo, setGeo] = useState<GeoSelection>(EMPTY_GEO_SELECTION);
  const [missingGeo, setMissingGeo] = useState(false);
  const [orphans, setOrphans] = useState(false);
  const [sortBy, setSortBy] =
    useState<DestinationSortField>("destination_display");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [creating, setCreating] = useState(false);

  const filters = useMemo(
    () => ({
      q: debouncedQ || undefined,
      country_id: geo.country_id || undefined,
      admin_area_1_id: geo.admin_area_1_id || undefined,
      admin_area_2_id: geo.admin_area_2_id || undefined,
      municipality_id: geo.municipality_id || undefined,
      place_id: geo.place_id || undefined,
      missing_geo: missingGeo || undefined,
      orphans: orphans || undefined,
      sort_by: sortBy,
      order,
      page,
      page_size: pageSize,
    }),
    [debouncedQ, geo, missingGeo, orphans, sortBy, order, page, pageSize]
  );

  // Any filter/sort change must go back to the first page: every setter
  // below is wrapped so the page resets in the same event handler.
  const resetPage = () => setPage(1);

  const query = useQuery({
    queryKey: ck.destinations(filters),
    queryFn: () => listDestinations(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  const activeFilters =
    Boolean(
      debouncedQ ||
        geo.country_id ||
        geo.admin_area_1_id ||
        geo.admin_area_2_id ||
        geo.municipality_id ||
        geo.place_id
    ) ||
    missingGeo ||
    orphans;

  const clearFilters = () => {
    setQ("");
    setGeo(EMPTY_GEO_SELECTION);
    setMissingGeo(false);
    setOrphans(false);
    resetPage();
  };

  const toggleSort = (field: DestinationSortField) => {
    if (sortBy === field) {
      setOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setOrder("asc");
    }
    resetPage();
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Destinos"
          description="Destinos del buscador, derivados de las propiedades."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Destinos"
        description="Data derivada de las propiedades que alimenta el buscador de destinos. El display se deriva de la jerarquía geográfica."
        onNew={() => setCreating(true)}
        newLabel="Nuevo destino"
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button
          variant={missingGeo ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setMissingGeo((v) => !v);
            resetPage();
          }}
        >
          <MapPinOff />
          Sin jerarquía
        </Button>
        <Button
          variant={orphans ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setOrphans((v) => !v);
            resetPage();
          }}
        >
          <Ghost />
          Huérfanos
        </Button>
        {activeFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X />
            Limpiar filtros
          </Button>
        )}
      </div>

      <FilterBar>
        <div className="sm:col-span-2">
          <Field label="Búsqueda">
            <SearchInput
              value={q}
              onChange={(v) => {
                setQ(v);
                resetPage();
              }}
              placeholder="Display del destino…"
            />
          </Field>
        </div>
        <DestinationGeoFields
          value={geo}
          onChange={(v) => {
            setGeo(v);
            resetPage();
          }}
          allowAll
        />
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead
                field="destination_display"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Display
              </SortHead>
              <SortHead
                field="destination_structure"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Estructura
              </SortHead>
              <TableHead>Texto</TableHead>
              <TableHead>Icono</TableHead>
              <TableHead>Propiedades</TableHead>
              <TableHead>Sync</TableHead>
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
              colSpan={8}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((d) => (
              <TableRow key={d.destination_display}>
                <TableCell className="max-w-[20rem]">
                  <Link
                    href={`/destinations/${encodeURIComponent(d.destination_display)}`}
                    className="block truncate font-medium hover:underline"
                    title={d.destination_display}
                  >
                    {d.destination_display}
                  </Link>
                </TableCell>
                <TableCell>
                  <StructureChips
                    structure={d.destination_structure}
                    labels={d.destination_structure_labels}
                  />
                </TableCell>
                <TableCell className="max-w-[14rem]">
                  <p
                    className="truncate text-sm"
                    title={d.destination_for ?? undefined}
                  >
                    {d.destination_for || "—"}
                  </p>
                </TableCell>
                <TableCell>
                  <FaIconPreview
                    icon={d.fa_icon}
                    style={d.fa_style}
                    color={d.fa_color}
                  />
                </TableCell>
                <TableCell>{d.properties_count}</TableCell>
                <TableCell>
                  <DestinationSyncBadge status={d.outbox_status} />
                </TableCell>
                <TableCell>
                  <DateText value={d.updated_at} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="icon">
                    <Link
                      href={`/destinations/${encodeURIComponent(d.destination_display)}`}
                      aria-label="Ver ficha"
                    >
                      <Eye />
                    </Link>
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

      {creating && (
        <CreateDestinationDialog onClose={() => setCreating(false)} />
      )}
    </div>
  );
}
