"use client";

import { useQuery } from "@tanstack/react-query";

import {
  listAdminAreas1,
  listAdminAreas2,
  listCountries,
  listMacroLocationSummaries,
  listMunicipalities,
  listPlaces,
  qk,
} from "./geo";
import {
  catk,
  listCapabilities,
  listCurrencies,
  listHostCategories,
  listLanguages,
  listNamedTypes,
} from "./catalogs";
import type { NamedTypeResource } from "./types";

// Lightweight option hooks used to populate FK selects and chained filters.
// They intentionally omit the free-text `q` so option lists stay cache-stable.

export function useCountryOptions() {
  return useQuery({
    queryKey: qk.countries(),
    queryFn: () => listCountries(),
    staleTime: 5 * 60_000,
  });
}

export function useAdminArea1Options(countryId?: string) {
  return useQuery({
    queryKey: qk.adminAreas1({ country_id: countryId }),
    queryFn: () => listAdminAreas1({ country_id: countryId }),
    enabled: Boolean(countryId),
    staleTime: 5 * 60_000,
  });
}

// Variante por ISO alpha-2 para pantallas que manejan `country_code` (sin
// necesidad de resolver el id entero del país).
export function useAdminArea1OptionsByCountryCode(countryCode?: string) {
  return useQuery({
    queryKey: qk.adminAreas1({ country_code: countryCode }),
    queryFn: () => listAdminAreas1({ country_code: countryCode }),
    enabled: Boolean(countryCode),
    staleTime: 5 * 60_000,
  });
}

export function useAdminArea2Options(adminArea1Id?: string) {
  return useQuery({
    queryKey: qk.adminAreas2({ admin_area_1_id: adminArea1Id }),
    queryFn: () => listAdminAreas2({ admin_area_1_id: adminArea1Id }),
    enabled: Boolean(adminArea1Id),
    staleTime: 5 * 60_000,
  });
}

export function useMunicipalityOptions(f: {
  countryId?: string;
  adminArea1Id?: string;
  adminArea2Id?: string;
}) {
  const filters = {
    country_id: f.countryId,
    admin_area_1_id: f.adminArea1Id,
    admin_area_2_id: f.adminArea2Id,
  };
  return useQuery({
    queryKey: qk.municipalities(filters),
    queryFn: () => listMunicipalities(filters),
    enabled: Boolean(f.countryId || f.adminArea1Id || f.adminArea2Id),
    staleTime: 5 * 60_000,
  });
}

export function usePlaceOptions(f: {
  countryId?: string;
  adminArea1Id?: string;
  adminArea2Id?: string;
}) {
  const filters = {
    country_id: f.countryId,
    admin_area_1_id: f.adminArea1Id,
    admin_area_2_id: f.adminArea2Id,
  };
  return useQuery({
    queryKey: qk.places(filters),
    queryFn: () => listPlaces(filters),
    enabled: Boolean(f.countryId || f.adminArea1Id || f.adminArea2Id),
    staleTime: 5 * 60_000,
  });
}

// Macro ubicaciones (geo_macro_location_rules) para el filtro de
// propiedades. Sin paginación; country/admin1 se omiten porque hoy toda la
// tabla es Chile/*.
export function useMacroLocationOptions(enabled = true) {
  return useQuery({
    queryKey: qk.macroSummaries({}),
    queryFn: () => listMacroLocationSummaries({}),
    enabled,
    staleTime: 5 * 60_000,
  });
}

// Catalog option hooks (active/enabled rows only) for the user-edit selects.
// The lists are paginated server-side; 200 covers these small catalogs.
const OPTIONS_PAGE = { active: true, page_size: 200 } as const;

/**
 * Codes de un catálogo multi-idioma (listing kinds/tiers) ordenados por
 * sort_order. Con `activeOnly` solo los habilitados (opciones asignables);
 * sin él también los deshabilitados (filtros y badges). Misma query key base
 * que el mantenedor (["catalog-<r>", …]): sus writes la invalidan.
 */
export function useNamedTypeOptions(
  resource: NamedTypeResource,
  { activeOnly = false, enabled = true } = {}
) {
  const filters = {
    ...(activeOnly ? { active: true } : {}),
    sort_by: "sort_order",
    order: "asc",
    page_size: 100,
  };
  return useQuery({
    queryKey: catk.namedTypes(resource, filters),
    queryFn: () => listNamedTypes(resource, filters).then((r) => r.items),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useLanguageOptions(enabled = true) {
  return useQuery({
    queryKey: catk.languages(OPTIONS_PAGE),
    queryFn: () => listLanguages(OPTIONS_PAGE).then((r) => r.items),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useCurrencyOptions() {
  return useQuery({
    queryKey: catk.currencies(OPTIONS_PAGE),
    queryFn: () => listCurrencies(OPTIONS_PAGE).then((r) => r.items),
    staleTime: 5 * 60_000,
  });
}

export function useCapabilityOptions(enabled = true) {
  return useQuery({
    queryKey: catk.capabilities(OPTIONS_PAGE),
    queryFn: () => listCapabilities(OPTIONS_PAGE).then((r) => r.items),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useHostCategoryOptions(enabled = true) {
  return useQuery({
    queryKey: catk.hostCategories(OPTIONS_PAGE),
    queryFn: () => listHostCategories(OPTIONS_PAGE).then((r) => r.items),
    enabled,
    staleTime: 5 * 60_000,
  });
}
