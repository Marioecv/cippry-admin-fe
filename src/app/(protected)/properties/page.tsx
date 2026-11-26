"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Eye, Gavel, ImageOff, MapPinOff, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  MonoId,
  PageHeader,
  SearchInput,
  StateRow,
} from "@/components/geo/section-ui";
import {
  ADMIN_STATUS_LABEL,
  AdminStatusBadge,
  DateText,
  ForbiddenPanel,
  Money,
  Pagination,
} from "@/components/console/console-ui";
import {
  ListingKindBadge,
  listingKindOption,
} from "@/components/console/listing-kind";
import { ListingTierBadge } from "@/components/console/listing-tier";
import { ModerationDialog } from "@/components/console/moderation-dialog";
import { ck, listProperties } from "@/lib/console";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import {
  useAdminArea1Options,
  useAdminArea2Options,
  useCountryOptions,
  useNamedTypeOptions,
  useMacroLocationOptions,
  useMunicipalityOptions,
  usePlaceOptions,
} from "@/lib/hooks";
import {
  ADMIN_STATUSES,
  PROPERTY_SORT_FIELDS,
  type PropertyListItem,
  type PropertySortField,
  type SortOrder,
} from "@/lib/types";

const STATUS_OPTIONS = ADMIN_STATUSES.map((s) => ({
  id: s,
  label: ADMIN_STATUS_LABEL[s],
}));

const SORT_LABEL: Record<PropertySortField, string> = {
  created_at: "Creación",
  updated_at: "Actualización",
  title: "Título",
  price: "Precio",
  admin_status: "Estado",
  listing_kind: "Tipo de listing",
  overall_rating: "Rating",
};

const SORT_OPTIONS = PROPERTY_SORT_FIELDS.map((s) => ({
  id: s,
  label: SORT_LABEL[s],
}));

const ORDER_OPTIONS = [
  { id: "desc", label: "Descendente" },
  { id: "asc", label: "Ascendente" },
];

export default function PropertiesPage() {
  return (
    <Suspense fallback={null}>
      <PropertiesSection />
    </Suspense>
  );
}

function PropertiesSection() {
  const searchParams = useSearchParams();
  const { isReady, isSuperuser } = useAuth();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [adminStatus, setAdminStatus] = useState("");
  const [listingKind, setListingKind] = useState("");
  const [listingTier, setListingTier] = useState("");
  const [type, setType] = useState("");
  const debouncedType = useDebounced(type);
  const [userId, setUserId] = useState(searchParams.get("user_id") ?? "");
  const [countryId, setCountryId] = useState("");
  const [area1Id, setArea1Id] = useState("");
  const [area2Id, setArea2Id] = useState("");
  const [municipalityId, setMunicipalityId] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [macroLocation, setMacroLocation] = useState("");
  const [missingGeo, setMissingGeo] = useState(false);
  const [withoutImages, setWithoutImages] = useState(false);
  const [sortBy, setSortBy] = useState<PropertySortField>("created_at");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [moderating, setModerating] = useState<PropertyListItem | null>(null);

  const countries = useCountryOptions();
  const areas1 = useAdminArea1Options(countryId || undefined);
  const areas2 = useAdminArea2Options(area1Id || undefined);
  const municipalities = useMunicipalityOptions({
    countryId: countryId || undefined,
    adminArea1Id: area1Id || undefined,
    adminArea2Id: area2Id || undefined,
  });
  const places = usePlaceOptions({
    countryId: countryId || undefined,
    adminArea1Id: area1Id || undefined,
    adminArea2Id: area2Id || undefined,
  });
  const macroLocations = useMacroLocationOptions(isSuperuser);
  // Sin `active`: también se filtra por codes deshabilitados.
  const listingKinds = useNamedTypeOptions("property-listing-kinds", {
    enabled: isSuperuser,
  });
  const listingTiers = useNamedTypeOptions("property-listing-tiers", {
    enabled: isSuperuser,
  });

  const filters = useMemo(
    () => ({
      q: debouncedQ || undefined,
      admin_status: adminStatus || undefined,
      listing_kind: listingKind || undefined,
      listing_tier: listingTier || undefined,
      user_id: userId || undefined,
      type: debouncedType || undefined,
      country_id: countryId || undefined,
      admin_area_1_id: area1Id || undefined,
      admin_area_2_id: area2Id || undefined,
      municipality_id: municipalityId || undefined,
      place_id: placeId || undefined,
      macro_location: macroLocation || undefined,
      missing_geo: missingGeo || undefined,
      without_images: withoutImages || undefined,
      sort_by: sortBy,
      order,
      page,
      page_size: pageSize,
    }),
    [
      debouncedQ,
      adminStatus,
      listingKind,
      listingTier,
      userId,
      debouncedType,
      countryId,
      area1Id,
      area2Id,
      municipalityId,
      placeId,
      macroLocation,
      missingGeo,
      withoutImages,
      sortBy,
      order,
      page,
      pageSize,
    ]
  );

  // Any filter/sort change must go back to the first page: every setter
  // below is wrapped so the page resets in the same event handler.
  const resetPage = () => setPage(1);

  const query = useQuery({
    queryKey: ck.properties(filters),
    queryFn: () => listProperties(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  const activeFilters =
    Boolean(
      debouncedQ ||
        adminStatus ||
        listingKind ||
        listingTier ||
        userId ||
        debouncedType ||
        countryId ||
        area1Id ||
        area2Id ||
        municipalityId ||
        placeId ||
        macroLocation
    ) ||
    missingGeo ||
    withoutImages;

  const clearFilters = () => {
    setQ("");
    setAdminStatus("");
    setListingKind("");
    setListingTier("");
    setType("");
    setUserId("");
    setCountryId("");
    setArea1Id("");
    setArea2Id("");
    setMunicipalityId("");
    setPlaceId("");
    setMacroLocation("");
    setMissingGeo(false);
    setWithoutImages(false);
    resetPage();
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Propiedades"
          description="Revisión y moderación de alojamientos."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Propiedades"
        description="Revisa y corrige datos de alojamientos, y modera su visibilidad en el buscador."
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button
          variant={adminStatus === "under_review" ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setAdminStatus(adminStatus === "under_review" ? "" : "under_review");
            resetPage();
          }}
        >
          <Gavel />
          En revisión
        </Button>
        <Button
          variant={missingGeo ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setMissingGeo((v) => !v);
            resetPage();
          }}
        >
          <MapPinOff />
          Sin geolocalización
        </Button>
        <Button
          variant={withoutImages ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setWithoutImages((v) => !v);
            resetPage();
          }}
        >
          <ImageOff />
          Sin imágenes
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
              placeholder="Título, ciudad, región, calle, email del anfitrión o UUID…"
            />
          </Field>
        </div>
        <Field label="Estado de moderación">
          <FkSelect
            value={adminStatus}
            onChange={(v) => {
              setAdminStatus(v);
              resetPage();
            }}
            options={STATUS_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Tipo de listing">
          <FkSelect
            value={listingKind}
            onChange={(v) => {
              setListingKind(v);
              resetPage();
            }}
            options={(listingKinds.data ?? []).map(listingKindOption)}
            allowAll
            loading={listingKinds.isLoading}
            placeholder="Todos"
          />
        </Field>
        <Field label="Tier">
          <FkSelect
            value={listingTier}
            onChange={(v) => {
              setListingTier(v);
              resetPage();
            }}
            options={(listingTiers.data ?? []).map(listingKindOption)}
            allowAll
            loading={listingTiers.isLoading}
            placeholder="Todos"
          />
        </Field>
        <Field label="Tipo" htmlFor="f-type">
          <Input
            id="f-type"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              resetPage();
            }}
            placeholder="cabaña, depto…"
          />
        </Field>
        <Field label="País (geo)">
          <FkSelect
            value={countryId}
            onChange={(v) => {
              setCountryId(v);
              setArea1Id("");
              setArea2Id("");
              setMunicipalityId("");
              setPlaceId("");
              resetPage();
            }}
            options={(countries.data ?? []).map((c) => ({
              id: String(c.id),
              label: c.canonical_name,
            }))}
            allowAll
            loading={countries.isLoading}
            placeholder="Todos"
          />
        </Field>
        <Field label="Admin area 1">
          <FkSelect
            value={area1Id}
            onChange={(v) => {
              setArea1Id(v);
              setArea2Id("");
              setMunicipalityId("");
              setPlaceId("");
              resetPage();
            }}
            options={(areas1.data ?? []).map((a) => ({
              id: String(a.id),
              label: a.canonical_name,
            }))}
            allowAll
            disabled={!countryId}
            loading={areas1.isLoading}
            placeholder={countryId ? "Todas" : "Elige país"}
          />
        </Field>
        <Field label="Admin area 2">
          <FkSelect
            value={area2Id}
            onChange={(v) => {
              setArea2Id(v);
              setMunicipalityId("");
              setPlaceId("");
              resetPage();
            }}
            options={(areas2.data ?? []).map((a) => ({
              id: String(a.id),
              label: a.canonical_name,
            }))}
            allowAll
            disabled={!area1Id}
            loading={areas2.isLoading}
            placeholder={area1Id ? "Todas" : "Elige área 1"}
          />
        </Field>
        <Field label="Municipio">
          <FkSelect
            value={municipalityId}
            onChange={(v) => {
              setMunicipalityId(v);
              resetPage();
            }}
            options={(municipalities.data ?? []).map((m) => ({
              id: String(m.id),
              label: m.canonical_name,
            }))}
            allowAll
            disabled={!countryId}
            loading={municipalities.isLoading}
            placeholder={countryId ? "Todos" : "Elige país"}
          />
        </Field>
        <Field label="Lugar">
          <FkSelect
            value={placeId}
            onChange={(v) => {
              setPlaceId(v);
              resetPage();
            }}
            options={(places.data ?? []).map((p) => ({
              id: String(p.id),
              label: p.canonical_name,
            }))}
            allowAll
            disabled={!countryId}
            loading={places.isLoading}
            placeholder={countryId ? "Todos" : "Elige país"}
          />
        </Field>
        <Field label="Macro zona">
          <FkSelect
            value={macroLocation}
            onChange={(v) => {
              setMacroLocation(v);
              resetPage();
            }}
            options={(macroLocations.data ?? []).map((m) => ({
              id: m.macro_location,
              label: m.macro_location,
            }))}
            allowAll
            loading={macroLocations.isLoading}
            placeholder="Todas"
          />
        </Field>
        <Field label="Anfitrión (UUID)" htmlFor="f-user">
          <Input
            id="f-user"
            value={userId}
            onChange={(e) => {
              setUserId(e.target.value);
              resetPage();
            }}
            placeholder="user_id"
            className="font-mono text-xs"
          />
        </Field>
        <Field label="Ordenar por">
          <FkSelect
            value={sortBy}
            onChange={(v) => {
              setSortBy(v as PropertySortField);
              resetPage();
            }}
            options={SORT_OPTIONS}
            placeholder="Creación"
          />
        </Field>
        <Field label="Orden">
          <FkSelect
            value={order}
            onChange={(v) => {
              setOrder(v as SortOrder);
              resetPage();
            }}
            options={ORDER_OPTIONS}
            placeholder="Descendente"
          />
        </Field>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Propiedad</TableHead>
              <TableHead>Anfitrión</TableHead>
              <TableHead>Ubicación</TableHead>
              <TableHead>Destino</TableHead>
              <TableHead>Macro-locations</TableHead>
              <TableHead>País</TableHead>
              <TableHead>Área 1</TableHead>
              <TableHead>Área 2</TableHead>
              <TableHead>Municipio</TableHead>
              <TableHead>Lugar</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Listing</TableHead>
              <TableHead>Tier</TableHead>
              <TableHead>Precio</TableHead>
              <TableHead>Imgs</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Revisado</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={19}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="max-w-[18rem]">
                  <Link
                    href={`/properties/${p.id}`}
                    className="block truncate font-medium hover:underline"
                    title={p.title}
                  >
                    {p.title}
                  </Link>
                  <MonoId id={p.id} />
                </TableCell>
                <TableCell className="max-w-[14rem]">
                  <p className="truncate text-sm">{p.host_name ?? "—"}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.host_email ?? "—"}
                  </p>
                </TableCell>
                <TableCell className="max-w-[12rem]">
                  <p className="truncate text-sm">
                    {p.city_display ?? p.city ?? "—"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.region_display ?? p.region ?? "—"}
                  </p>
                </TableCell>
                <TableCell className="max-w-[14rem]">
                  <span
                    className="block truncate text-sm"
                    title={p.destination_display ?? undefined}
                  >
                    {p.destination_display ?? "—"}
                  </span>
                </TableCell>
                <TableCell className="max-w-[12rem]">
                  {p.macro_locations?.length ? (
                    <span
                      className="block truncate text-xs text-muted-foreground"
                      title={p.macro_locations.join(", ")}
                    >
                      {p.macro_locations.join(", ")}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-sm">
                  {p.country_name ?? p.country_display ?? "—"}
                </TableCell>
                <TableCell className="text-sm">
                  {p.admin_area_1_name ?? "—"}
                </TableCell>
                <TableCell className="text-sm">
                  {p.admin_area_2_name ?? "—"}
                </TableCell>
                <TableCell className="text-sm">
                  {p.municipality_name ?? "—"}
                </TableCell>
                <TableCell className="text-sm">
                  {p.place_name ?? "—"}
                </TableCell>
                <TableCell>{p.type ?? "—"}</TableCell>
                <TableCell>
                  <ListingKindBadge kind={p.listing_kind} />
                </TableCell>
                <TableCell>
                  {p.listing_tier ? (
                    <ListingTierBadge tier={p.listing_tier} />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <Money amount={p.price} currency={p.currency_code} />
                </TableCell>
                <TableCell>
                  {p.images_count === 0 ? (
                    <Badge variant="destructive">0</Badge>
                  ) : (
                    p.images_count
                  )}
                </TableCell>
                <TableCell>
                  {p.overall_rating != null ? (
                    <span className="text-sm">
                      {p.overall_rating} ({p.reviews_count ?? 0})
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <AdminStatusBadge status={p.admin_status} />
                  {p.admin_notes && (
                    <p
                      className="mt-1 max-w-[12rem] truncate text-xs text-muted-foreground"
                      title={p.admin_notes}
                    >
                      {p.admin_notes}
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <DateText value={p.reviewed_at} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setModerating(p)}
                      aria-label="Moderar"
                      title="Moderar"
                    >
                      <Gavel />
                    </Button>
                    <Button asChild variant="ghost" size="icon">
                      <Link href={`/properties/${p.id}`} aria-label="Ver ficha">
                        <Eye />
                      </Link>
                    </Button>
                  </div>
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

      {moderating && (
        <ModerationDialog
          propertyId={moderating.id}
          propertyTitle={moderating.title}
          currentStatus={moderating.admin_status}
          currentNotes={moderating.admin_notes}
          onClose={() => setModerating(null)}
        />
      )}
    </div>
  );
}
