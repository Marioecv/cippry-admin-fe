"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TagsInput } from "@/components/ui/tags-input";
import { FkSelect } from "@/components/geo/fk-select";
import { Field } from "@/components/geo/section-ui";
import {
  FieldError,
  InlineNotice,
  Panel,
} from "@/components/console/console-ui";
import {
  INACTIVE_SUFFIX,
  listingKindOption,
} from "@/components/console/listing-kind";
import { ApiError } from "@/lib/api";
import { updateProperty } from "@/lib/console";
import {
  useAdminArea1Options,
  useAdminArea2Options,
  useCountryOptions,
  useNamedTypeOptions,
  useMunicipalityOptions,
  usePlaceOptions,
} from "@/lib/hooks";
import { DEFAULT_LISTING_KIND } from "@/lib/types";
import type {
  PropertyDetail,
  PropertyEditableField,
  PropertyPatch,
} from "@/lib/types";

type ScalarKind = "text" | "textarea" | "int" | "float";

interface ScalarDesc {
  name: PropertyEditableField;
  label: string;
  kind: ScalarKind;
  /** NOT NULL in the database: an empty value is rejected with 400. */
  required?: boolean;
  wide?: boolean;
}

const CONTENT_FIELDS: ScalarDesc[] = [
  { name: "title", label: "Título", kind: "text", required: true, wide: true },
  {
    name: "description",
    label: "Descripción",
    kind: "textarea",
    required: true,
    wide: true,
  },
  {
    name: "area_description",
    label: "Descripción del área",
    kind: "textarea",
    required: true,
    wide: true,
  },
  {
    name: "area_description_display",
    label: "Área (display)",
    kind: "text",
    required: true,
    wide: true,
  },
  {
    name: "destination_display",
    label: "Destino (display)",
    kind: "text",
    required: true,
    wide: true,
  },
  { name: "rule_notes", label: "Notas de reglas", kind: "textarea", wide: true },
  {
    name: "how_to_get_there",
    label: "Cómo llegar",
    kind: "textarea",
    wide: true,
  },
  {
    name: "climate_description",
    label: "Clima",
    kind: "textarea",
    wide: true,
  },
];

const ADDRESS_FIELDS: ScalarDesc[] = [
  { name: "street", label: "Calle", kind: "text", required: true },
  { name: "number", label: "Número", kind: "text", required: true },
  { name: "unit", label: "Unidad / depto", kind: "text" },
  { name: "commune", label: "Comuna", kind: "text" },
  { name: "commune_display", label: "Comuna (display)", kind: "text" },
  { name: "city", label: "Ciudad", kind: "text", required: true },
  { name: "city_display", label: "Ciudad (display)", kind: "text", required: true },
  { name: "region", label: "Región", kind: "text", required: true },
  {
    name: "region_display",
    label: "Región (display)",
    kind: "text",
    required: true,
  },
  { name: "country", label: "País", kind: "text", required: true },
  {
    name: "country_display",
    label: "País (display)",
    kind: "text",
    required: true,
  },
];

const COMMERCIAL_FIELDS: ScalarDesc[] = [
  { name: "price", label: "Precio (entero)", kind: "int" },
  { name: "currency_code", label: "Moneda", kind: "text", required: true },
  { name: "time_zone", label: "Zona horaria", kind: "text", required: true },
  {
    name: "min_stay_nights",
    label: "Noches mínimas",
    kind: "int",
    required: true,
  },
  {
    name: "max_stay_nights",
    label: "Noches máximas",
    kind: "int",
    required: true,
  },
  { name: "type", label: "Tipo de alojamiento", kind: "text", required: true },
];

const CAPACITY_FIELDS: ScalarDesc[] = [
  { name: "rooms", label: "Habitaciones", kind: "int", required: true },
  { name: "bathrooms", label: "Baños", kind: "int", required: true },
  { name: "beds", label: "Camas", kind: "int", required: true },
  { name: "tvs", label: "TVs", kind: "int", required: true },
  { name: "capacity", label: "Capacidad total", kind: "int", required: true },
  { name: "max_adults", label: "Máx. adultos", kind: "int", required: true },
  { name: "max_children", label: "Máx. niños", kind: "int", required: true },
  { name: "max_infants", label: "Máx. bebés", kind: "int", required: true },
];

const COORD_FIELDS: ScalarDesc[] = [
  { name: "latitude", label: "Latitud", kind: "float", required: true },
  { name: "longitude", label: "Longitud", kind: "float", required: true },
];

const ALL_SCALARS = [
  ...CONTENT_FIELDS,
  ...ADDRESS_FIELDS,
  ...COMMERCIAL_FIELDS,
  ...CAPACITY_FIELDS,
  ...COORD_FIELDS,
];

const ARRAY_FIELDS: { name: PropertyEditableField; label: string }[] = [
  { name: "macro_locations", label: "Macro-ubicaciones" },
  { name: "amenities", label: "Amenities" },
  { name: "property_rules", label: "Reglas de la propiedad" },
];

const GEO_FIELDS = [
  "country_id",
  "admin_area_1_id",
  "admin_area_2_id",
  "municipality_id",
  "place_id",
] as const;

function toInput(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function scalarState(p: PropertyDetail): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of ALL_SCALARS) out[d.name] = toInput(p[d.name]);
  return out;
}

function arrayState(p: PropertyDetail): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const a of ARRAY_FIELDS) {
    const v = p[a.name];
    out[a.name] = Array.isArray(v) ? (v as string[]) : [];
  }
  return out;
}

function geoState(p: PropertyDetail): Record<string, string> {
  const out: Record<string, string> = {};
  for (const g of GEO_FIELDS) out[g] = toInput(p[g]);
  return out;
}

function sameArray(a: string[], b: string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

export function PropertyEditForm({ property }: { property: PropertyDetail }) {
  const qc = useQueryClient();
  const [scalars, setScalars] = useState(() => scalarState(property));
  const [arrays, setArrays] = useState(() => arrayState(property));
  const [geo, setGeo] = useState(() => geoState(property));
  // Rows cached before the column existed arrive undefined -> standard.
  const originalListingKind = property.listing_kind ?? DEFAULT_LISTING_KIND;
  const [listingKind, setListingKind] = useState(originalListingKind);
  const [listingKindError, setListingKindError] = useState<string | null>(
    null
  );

  // Opciones asignables = codes habilitados. El valor actual de la propiedad
  // se agrega aunque esté deshabilitado (el backend acepta re-enviarlo); el
  // catálogo completo solo se usa para resolver su label.
  const activeKinds = useNamedTypeOptions("property-listing-kinds", {
    activeOnly: true,
  });
  const allKinds = useNamedTypeOptions("property-listing-kinds");
  const listingKindOptions = useMemo(() => {
    const opts = (activeKinds.data ?? []).map(listingKindOption);
    if (activeKinds.data && !opts.some((o) => o.id === originalListingKind)) {
      const current = allKinds.data?.find(
        (k) => k.code === originalListingKind
      );
      opts.push(
        current
          ? listingKindOption({ ...current, enabled: false })
          : { id: originalListingKind, label: originalListingKind + INACTIVE_SUFFIX }
      );
    }
    return opts;
  }, [activeKinds.data, allKinds.data, originalListingKind]);

  // El tier es opcional (columna nullable): "" en el formulario = null.
  const originalListingTier = property.listing_tier ?? null;
  const [listingTier, setListingTier] = useState(originalListingTier ?? "");
  const [listingTierError, setListingTierError] = useState<string | null>(
    null
  );
  const activeTiers = useNamedTypeOptions("property-listing-tiers", {
    activeOnly: true,
  });
  const allTiers = useNamedTypeOptions("property-listing-tiers");
  const listingTierOptions = useMemo(() => {
    const opts = (activeTiers.data ?? []).map(listingKindOption);
    if (
      activeTiers.data &&
      originalListingTier &&
      !opts.some((o) => o.id === originalListingTier)
    ) {
      const current = allTiers.data?.find(
        (k) => k.code === originalListingTier
      );
      opts.push(
        current
          ? listingKindOption({ ...current, enabled: false })
          : { id: originalListingTier, label: originalListingTier + INACTIVE_SUFFIX }
      );
    }
    return opts;
  }, [activeTiers.data, allTiers.data, originalListingTier]);

  const countries = useCountryOptions();
  const areas1 = useAdminArea1Options(geo.country_id || undefined);
  const areas2 = useAdminArea2Options(geo.admin_area_1_id || undefined);
  const municipalities = useMunicipalityOptions({
    countryId: geo.country_id || undefined,
    adminArea1Id: geo.admin_area_1_id || undefined,
    adminArea2Id: geo.admin_area_2_id || undefined,
  });
  const places = usePlaceOptions({
    countryId: geo.country_id || undefined,
    adminArea1Id: geo.admin_area_1_id || undefined,
    adminArea2Id: geo.admin_area_2_id || undefined,
  });

  const reset = () => {
    setScalars(scalarState(property));
    setArrays(arrayState(property));
    setGeo(geoState(property));
    setListingKind(originalListingKind);
    setListingKindError(null);
    setListingTier(originalListingTier ?? "");
    setListingTierError(null);
  };

  const buildPatch = (): PropertyPatch => {
    const patch: PropertyPatch = {};

    for (const d of ALL_SCALARS) {
      const raw = (scalars[d.name] ?? "").trim();
      const original = property[d.name] ?? null;

      if (d.kind === "text" || d.kind === "textarea") {
        if (d.required && raw === "") {
          throw new Error(`“${d.label}” es obligatorio y no admite vacío.`);
        }
        const next = raw === "" ? null : raw;
        if (next !== original) patch[d.name] = next;
        continue;
      }

      if (raw === "") {
        if (d.required) {
          throw new Error(`“${d.label}” es obligatorio y no admite vacío.`);
        }
        if (original !== null) patch[d.name] = null;
        continue;
      }

      const n = Number(raw);
      if (!Number.isFinite(n)) {
        throw new Error(`“${d.label}”: valor numérico inválido.`);
      }
      if (d.kind === "int" && !Number.isInteger(n)) {
        throw new Error(`“${d.label}” debe ser un número entero.`);
      }
      if (n !== original) patch[d.name] = n;
    }

    for (const g of GEO_FIELDS) {
      const raw = (geo[g] ?? "").trim();
      const original = (property[g] as number | null) ?? null;
      if (raw === "") {
        if (original !== null) patch[g] = null;
        continue;
      }
      const n = Number(raw);
      if (!Number.isInteger(n)) {
        throw new Error(`El id de geolocalización “${g}” debe ser entero.`);
      }
      if (n !== original) patch[g] = n;
    }

    for (const a of ARRAY_FIELDS) {
      const next = arrays[a.name] ?? [];
      const original = Array.isArray(property[a.name])
        ? (property[a.name] as string[])
        : [];
      // Arrays are always sent complete, never as deltas.
      if (!sameArray(next, original)) patch[a.name] = next;
    }

    // Catalog code, always a non-null value: send only when changed.
    if (listingKind !== originalListingKind) {
      patch.listing_kind = listingKind;
    }

    // Tier opcional: null explícito limpia el tier en el backend.
    const tierNext = listingTier || null;
    if (tierNext !== originalListingTier) {
      patch.listing_tier = tierNext;
    }

    const min = patch.min_stay_nights ?? property.min_stay_nights;
    const max = patch.max_stay_nights ?? property.max_stay_nights;
    if (typeof min === "number" && typeof max === "number" && max < min) {
      throw new Error("Las noches máximas no pueden ser menores que las mínimas.");
    }

    return patch;
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const patch = buildPatch();
      if (Object.keys(patch).length === 0) {
        throw new Error("No hay cambios para guardar.");
      }
      return updateProperty(property.id, patch);
    },
    onMutate: () => {
      setListingKindError(null);
      setListingTierError(null);
    },
    onSuccess: (updated) => {
      toast.success("Propiedad actualizada.");
      qc.setQueryData(["property", property.id], updated);
      qc.invalidateQueries({ queryKey: ["property", property.id] });
      qc.invalidateQueries({ queryKey: ["properties"] });
    },
    onError: (err) => {
      // Normalmente alguien deshabilitó el code mientras se editaba: se
      // muestra junto al campo y se refrescan las opciones.
      if (
        err instanceof ApiError &&
        err.status === 400 &&
        err.message.startsWith("listing_kind inválido")
      ) {
        setListingKindError(err.message);
        void qc.invalidateQueries({
          queryKey: ["catalog-property-listing-kinds"],
        });
      }
      if (
        err instanceof ApiError &&
        err.status === 400 &&
        err.message.startsWith("listing_tier inválido")
      ) {
        setListingTierError(err.message);
        void qc.invalidateQueries({
          queryKey: ["catalog-property-listing-tiers"],
        });
      }
      toast.error(
        err instanceof Error ? err.message : "No se pudo guardar la propiedad."
      );
    },
  });

  const dirty = useMemo(() => {
    try {
      return Object.keys(buildPatch()).length > 0;
    } catch {
      return true; // a validation error means the operator changed something
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scalars, arrays, geo, listingKind, listingTier, property]);

  const renderScalar = (d: ScalarDesc) => (
    <div key={d.name} className={d.wide ? "sm:col-span-2" : undefined}>
      <Field label={d.required ? `${d.label} *` : d.label} htmlFor={d.name}>
        {d.kind === "textarea" ? (
          <Textarea
            id={d.name}
            value={scalars[d.name] ?? ""}
            onChange={(e) =>
              setScalars((s) => ({ ...s, [d.name]: e.target.value }))
            }
          />
        ) : (
          <Input
            id={d.name}
            value={scalars[d.name] ?? ""}
            inputMode={
              d.kind === "int"
                ? "numeric"
                : d.kind === "float"
                  ? "decimal"
                  : undefined
            }
            onChange={(e) =>
              setScalars((s) => ({ ...s, [d.name]: e.target.value }))
            }
          />
        )}
      </Field>
    </div>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
    >
      <Panel title="Contenido" description="Textos visibles para el huésped.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CONTENT_FIELDS.map(renderScalar)}
        </div>
      </Panel>

      <Panel title="Dirección">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ADDRESS_FIELDS.map(renderScalar)}
        </div>
      </Panel>

      <Panel
        title="Geolocalización"
        description={`IDs del catálogo geográfico + coordenadas. Valores actuales: country_id=${property.country_id ?? "NULL"}, admin_area_1_id=${property.admin_area_1_id ?? "NULL"}, admin_area_2_id=${property.admin_area_2_id ?? "NULL"}, municipality_id=${property.municipality_id ?? "NULL"}, place_id=${property.place_id ?? "NULL"}.`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="País (country_id)">
            <FkSelect
              value={geo.country_id}
              onChange={(v) =>
                setGeo({
                  country_id: v,
                  admin_area_1_id: "",
                  admin_area_2_id: "",
                  municipality_id: "",
                  place_id: "",
                })
              }
              options={(countries.data ?? []).map((c) => ({
                id: String(c.id),
                label: c.canonical_name,
              }))}
              allowAll
              allLabel="(sin asignar)"
              loading={countries.isLoading}
              placeholder="Sin asignar"
            />
          </Field>
          <Field label="Admin area 1">
            <FkSelect
              value={geo.admin_area_1_id}
              onChange={(v) =>
                setGeo((g) => ({
                  ...g,
                  admin_area_1_id: v,
                  admin_area_2_id: "",
                  municipality_id: "",
                  place_id: "",
                }))
              }
              options={(areas1.data ?? []).map((a) => ({
                id: String(a.id),
                label: a.canonical_name,
              }))}
              allowAll
              allLabel="(sin asignar)"
              disabled={!geo.country_id}
              loading={areas1.isLoading}
              placeholder={geo.country_id ? "Sin asignar" : "Elige país"}
            />
          </Field>
          <Field label="Admin area 2">
            <FkSelect
              value={geo.admin_area_2_id}
              onChange={(v) =>
                setGeo((g) => ({
                  ...g,
                  admin_area_2_id: v,
                  municipality_id: "",
                  place_id: "",
                }))
              }
              options={(areas2.data ?? []).map((a) => ({
                id: String(a.id),
                label: a.canonical_name,
              }))}
              allowAll
              allLabel="(sin asignar)"
              disabled={!geo.admin_area_1_id}
              loading={areas2.isLoading}
              placeholder={
                geo.admin_area_1_id ? "Sin asignar" : "Elige área 1"
              }
            />
          </Field>
          <Field label="Municipio">
            <FkSelect
              value={geo.municipality_id}
              onChange={(v) => setGeo((g) => ({ ...g, municipality_id: v }))}
              options={(municipalities.data ?? []).map((m) => ({
                id: String(m.id),
                label: m.canonical_name,
              }))}
              allowAll
              allLabel="(sin asignar)"
              disabled={!geo.country_id}
              loading={municipalities.isLoading}
              placeholder={geo.country_id ? "Sin asignar" : "Elige país"}
            />
          </Field>
          <Field label="Lugar">
            <FkSelect
              value={geo.place_id}
              onChange={(v) => setGeo((g) => ({ ...g, place_id: v }))}
              options={(places.data ?? []).map((p) => ({
                id: String(p.id),
                label: p.canonical_name,
              }))}
              allowAll
              allLabel="(sin asignar)"
              disabled={!geo.country_id}
              loading={places.isLoading}
              placeholder={geo.country_id ? "Sin asignar" : "Elige país"}
            />
          </Field>
          {COORD_FIELDS.map(renderScalar)}
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Macro-ubicaciones" htmlFor="macro_locations">
              <TagsInput
                id="macro_locations"
                value={arrays.macro_locations ?? []}
                onChange={(v) =>
                  setArrays((a) => ({ ...a, macro_locations: v }))
                }
              />
            </Field>
          </div>
        </div>
      </Panel>

      <Panel
        title="Comercial y estadía"
        description="El tipo de listing es interno: lo asigna el equipo, no el anfitrión."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COMMERCIAL_FIELDS.map(renderScalar)}
          <Field label="Tipo de listing" htmlFor="listing_kind">
            <FkSelect
              id="listing_kind"
              value={listingKind}
              onChange={(v) => {
                setListingKind(v);
                setListingKindError(null);
              }}
              options={listingKindOptions}
              loading={activeKinds.isLoading}
              valueLabel={
                activeKinds.isLoading ? listingKind : undefined
              }
              placeholder="Selecciona…"
            />
            <FieldError
              message={
                listingKindError ??
                (activeKinds.error instanceof Error
                  ? activeKinds.error.message
                  : null)
              }
            />
          </Field>
          <Field label="Tier comercial" htmlFor="listing_tier">
            <FkSelect
              id="listing_tier"
              value={listingTier}
              onChange={(v) => {
                setListingTier(v);
                setListingTierError(null);
              }}
              options={listingTierOptions}
              allowAll
              allLabel="— Sin tier —"
              loading={activeTiers.isLoading}
              valueLabel={
                activeTiers.isLoading ? listingTier || undefined : undefined
              }
              placeholder="— Sin tier —"
            />
            <FieldError
              message={
                listingTierError ??
                (activeTiers.error instanceof Error
                  ? activeTiers.error.message
                  : null)
              }
            />
          </Field>
        </div>
      </Panel>

      <Panel title="Capacidades">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CAPACITY_FIELDS.map(renderScalar)}
        </div>
      </Panel>

      <Panel
        title="Amenities y reglas"
        description="Los arrays se envían completos, no como diferencias."
      >
        <div className="grid grid-cols-1 gap-3">
          <Field label="Amenities" htmlFor="amenities">
            <TagsInput
              id="amenities"
              value={arrays.amenities ?? []}
              onChange={(v) => setArrays((a) => ({ ...a, amenities: v }))}
            />
          </Field>
          <Field label="Reglas" htmlFor="property_rules">
            <TagsInput
              id="property_rules"
              value={arrays.property_rules ?? []}
              onChange={(v) => setArrays((a) => ({ ...a, property_rules: v }))}
            />
          </Field>
        </div>
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <InlineNotice>
          Solo se envían los campos modificados. Los campos obligatorios no
          admiten vacío.
        </InlineNotice>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={reset}
            disabled={!dirty || mutation.isPending}
          >
            <RotateCcw />
            Descartar cambios
          </Button>
          <Button type="submit" disabled={!dirty || mutation.isPending}>
            {mutation.isPending ? <Loader2 className="animate-spin" /> : <Save />}
            Guardar cambios
          </Button>
        </div>
      </div>
    </form>
  );
}
