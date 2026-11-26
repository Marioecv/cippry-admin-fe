// Data-access layer for the geographic entities and admin management.
// All of these require a superuser Bearer token (enforced by the backend).

import { apiFetch } from "./api";
import type {
  AdminArea1,
  AdminArea2,
  AdminUser,
  Country,
  CreateAdminResponse,
  GeoMacroLocationRule,
  GeoMacroRuleDeleteResponse,
  GeoMacroRuleKey,
  GeoMacroRulePatch,
  GeoMacroRulePatchResponse,
  GeoMacroSummary,
  GeoPromptText,
  GeoPromptTextKeys,
  GeoStructure,
  GeoStructureI18n,
  GeoStructureI18nPayload,
  GeoStructurePayload,
  MacroRuleSortField,
  Municipality,
  Paginated,
  Place,
  Role,
  SortOrder,
} from "./types";

// ---------------------------------------------------------------------------
// Query keys (stable, filter-aware) for @tanstack/react-query.
// ---------------------------------------------------------------------------
export const qk = {
  me: ["me"] as const,
  admins: ["admins"] as const,
  countries: (q?: string) => ["countries", { q: q ?? "" }] as const,
  adminAreas1: (f: {
    country_id?: string;
    country_code?: string;
    q?: string;
  }) =>
    [
      "admin-areas-1",
      {
        country_id: f.country_id ?? "",
        country_code: f.country_code ?? "",
        q: f.q ?? "",
      },
    ] as const,
  adminAreas2: (f: { admin_area_1_id?: string; q?: string }) =>
    [
      "admin-areas-2",
      { admin_area_1_id: f.admin_area_1_id ?? "", q: f.q ?? "" },
    ] as const,
  municipalities: (f: {
    country_id?: string;
    admin_area_1_id?: string;
    admin_area_2_id?: string;
    q?: string;
  }) => ["municipalities", { ...f }] as const,
  places: (f: {
    country_id?: string;
    admin_area_1_id?: string;
    admin_area_2_id?: string;
    place_type?: string;
    q?: string;
  }) => ["places", { ...f }] as const,
  geoStructures: ["geo-structures"] as const,
  geoStructure: (countryId: string) =>
    ["geo-structures", countryId] as const,
  // Invalidate with { queryKey: ["geo-prompt-texts"] } to hit every language.
  promptTexts: (lang?: string) =>
    ["geo-prompt-texts", { lang: lang ?? "" }] as const,
  promptTextKeys: ["geo-prompt-text-keys"] as const,
  // Invalidate with { queryKey: ["geo-macro-rules"] } / ["geo-macro-summaries"]
  // to hit every filter combination.
  macroRules: (f: {
    country?: string;
    admin1?: string;
    macro_location?: string;
    q?: string;
    sort_by?: string;
    order?: string;
    page?: number;
    page_size?: number;
  }) => ["geo-macro-rules", { ...f }] as const,
  macroSummaries: (f: { country?: string; admin1?: string }) =>
    ["geo-macro-summaries", { ...f }] as const,
};

// ---------------------------------------------------------------------------
// Countries
// ---------------------------------------------------------------------------
export function listCountries(q?: string) {
  return apiFetch<Country[]>("/admin/geo/countries", { query: { q } });
}
export function getCountry(id: string) {
  return apiFetch<Country>(`/admin/geo/countries/${id}`);
}
export function createCountry(body: Partial<Country>) {
  return apiFetch<Country>("/admin/geo/countries", { method: "POST", body });
}
export function updateCountry(id: string, body: Partial<Country>) {
  return apiFetch<Country>(`/admin/geo/countries/${id}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Admin areas 1
// ---------------------------------------------------------------------------
// `country_code` (ISO alpha-2) es un atajo de `country_id` para consumidores
// que manejan el iso_code_2 directamente (e.g. property-tax-profiles).
export function listAdminAreas1(f: {
  country_id?: string;
  country_code?: string;
  q?: string;
}) {
  return apiFetch<AdminArea1[]>("/admin/geo/admin-areas-1", { query: f });
}
export function createAdminArea1(body: Partial<AdminArea1>) {
  return apiFetch<AdminArea1>("/admin/geo/admin-areas-1", {
    method: "POST",
    body,
  });
}
export function updateAdminArea1(id: string, body: Partial<AdminArea1>) {
  return apiFetch<AdminArea1>(`/admin/geo/admin-areas-1/${id}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Admin areas 2
// ---------------------------------------------------------------------------
export function listAdminAreas2(f: { admin_area_1_id?: string; q?: string }) {
  return apiFetch<AdminArea2[]>("/admin/geo/admin-areas-2", { query: f });
}
export function createAdminArea2(body: Partial<AdminArea2>) {
  return apiFetch<AdminArea2>("/admin/geo/admin-areas-2", {
    method: "POST",
    body,
  });
}
export function updateAdminArea2(id: string, body: Partial<AdminArea2>) {
  return apiFetch<AdminArea2>(`/admin/geo/admin-areas-2/${id}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Municipalities
// ---------------------------------------------------------------------------
export function listMunicipalities(f: {
  country_id?: string;
  admin_area_1_id?: string;
  admin_area_2_id?: string;
  q?: string;
}) {
  return apiFetch<Municipality[]>("/admin/geo/municipalities", { query: f });
}
export function createMunicipality(body: Partial<Municipality>) {
  return apiFetch<Municipality>("/admin/geo/municipalities", {
    method: "POST",
    body,
  });
}
export function updateMunicipality(id: string, body: Partial<Municipality>) {
  return apiFetch<Municipality>(`/admin/geo/municipalities/${id}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Places
// ---------------------------------------------------------------------------
export function listPlaces(f: {
  country_id?: string;
  admin_area_1_id?: string;
  admin_area_2_id?: string;
  place_type?: string;
  q?: string;
}) {
  return apiFetch<Place[]>("/admin/geo/places", { query: f });
}
export function createPlace(body: Partial<Place>) {
  return apiFetch<Place>("/admin/geo/places", { method: "POST", body });
}
export function updatePlace(id: string, body: Partial<Place>) {
  return apiFetch<Place>(`/admin/geo/places/${id}`, { method: "PATCH", body });
}

// ---------------------------------------------------------------------------
// Geo structures (per-country admin-level config consumed by the chat LLM).
// PK is `country_id`; creation is a PUT upsert, there is no POST.
// ---------------------------------------------------------------------------
export function listGeoStructures() {
  return apiFetch<GeoStructure[]>("/admin/geo/structures");
}
export function getGeoStructure(countryId: string) {
  return apiFetch<GeoStructure>(`/admin/geo/structures/${countryId}`);
}
export function upsertGeoStructure(
  countryId: string,
  body: GeoStructurePayload
) {
  return apiFetch<GeoStructure>(`/admin/geo/structures/${countryId}`, {
    method: "PUT",
    body,
  });
}
export function updateGeoStructure(
  countryId: string,
  body: Partial<GeoStructurePayload>
) {
  return apiFetch<GeoStructure>(`/admin/geo/structures/${countryId}`, {
    method: "PATCH",
    body,
  });
}
export function deleteGeoStructure(countryId: string) {
  return apiFetch<void>(`/admin/geo/structures/${countryId}`, {
    method: "DELETE",
  });
}
export function listGeoStructureI18n(countryId: string, language?: string) {
  return apiFetch<GeoStructureI18n[]>(
    `/admin/geo/structures/${countryId}/i18n`,
    { query: { language } }
  );
}
export function upsertGeoStructureI18n(
  countryId: string,
  body: GeoStructureI18nPayload
) {
  return apiFetch<GeoStructureI18n>(
    `/admin/geo/structures/${countryId}/i18n`,
    { method: "PUT", body }
  );
}
export function deleteGeoStructureI18n(countryId: string, language: string) {
  return apiFetch<void>(
    `/admin/geo/structures/${countryId}/i18n/${language}`,
    { method: "DELETE" }
  );
}

// ---------------------------------------------------------------------------
// Geo prompt texts (per-language overrides of the extraction prompt copy;
// a missing row falls back to the repo default in Spanish).
// ---------------------------------------------------------------------------
export function listPromptTexts(language?: string) {
  return apiFetch<GeoPromptText[]>("/admin/geo/prompt-texts", {
    query: { language },
  });
}
export function listPromptTextKeys() {
  return apiFetch<GeoPromptTextKeys>("/admin/geo/prompt-texts/keys");
}
export function upsertPromptTexts(
  language: string,
  texts: Record<string, string>
) {
  return apiFetch<GeoPromptText[]>(`/admin/geo/prompt-texts/${language}`, {
    method: "PUT",
    body: { texts },
  });
}
export function upsertPromptText(language: string, key: string, body: string) {
  return apiFetch<GeoPromptText>(
    `/admin/geo/prompt-texts/${language}/${key}`,
    { method: "PUT", body: { body } }
  );
}
export function deletePromptText(language: string, key: string) {
  return apiFetch<void>(`/admin/geo/prompt-texts/${language}/${key}`, {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Geo macro location rules (location_alias -> macro_location, partitioned by
// country/admin1). The PK is the whole tuple: PATCH/DELETE take the four key
// values as URL-encoded path segments, and PATCH can rename them (afterwards
// the NEW values identify the row — the list refresh handles the swap).
// ---------------------------------------------------------------------------
export function listMacroLocationRules(f: {
  country?: string;
  admin1?: string;
  macro_location?: string;
  q?: string;
  sort_by?: MacroRuleSortField;
  order?: SortOrder;
  page?: number;
  page_size?: number;
}) {
  return apiFetch<Paginated<GeoMacroLocationRule>>(
    "/admin/geo/macro-location-rules",
    { query: { ...f } }
  );
}
export function listMacroLocationSummaries(f: {
  country?: string;
  admin1?: string;
}) {
  return apiFetch<GeoMacroSummary[]>(
    "/admin/geo/macro-location-rules/macros",
    { query: { ...f } }
  );
}
export function createMacroLocationRule(body: {
  country?: string;
  admin1?: string;
  macro_location: string;
  location_alias: string;
  semantic_label: string;
}) {
  return apiFetch<GeoMacroLocationRule>("/admin/geo/macro-location-rules", {
    method: "POST",
    body,
  });
}
function macroRulePath(key: GeoMacroRuleKey) {
  return `/admin/geo/macro-location-rules/${[
    key.country,
    key.admin1,
    key.macro_location,
    key.location_alias,
  ]
    .map(encodeURIComponent)
    .join("/")}`;
}
export function updateMacroLocationRule(
  key: GeoMacroRuleKey,
  body: GeoMacroRulePatch
) {
  return apiFetch<GeoMacroRulePatchResponse>(macroRulePath(key), {
    method: "PATCH",
    body,
  });
}
export function deleteMacroLocationRule(key: GeoMacroRuleKey) {
  return apiFetch<GeoMacroRuleDeleteResponse>(macroRulePath(key), {
    method: "DELETE",
  });
}

// ---------------------------------------------------------------------------
// Back-office admins (superuser only).
// `/admin/users` is NOT used here: that endpoint now serves the service users
// (guests/hosts) section; POST /admin/users is only a legacy alias.
// ---------------------------------------------------------------------------
export function listAdmins() {
  return apiFetch<AdminUser[]>("/admin/admins");
}
export function createAdmin(body: { email: string; name: string; role: Role }) {
  return apiFetch<CreateAdminResponse>("/admin/admins", {
    method: "POST",
    body,
  });
}
