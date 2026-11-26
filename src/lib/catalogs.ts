// Data-access layer for the administrable catalogs: languages, currencies,
// user capabilities, host categories and exchange rates. All routes require
// a superuser Bearer token (enforced by the backend).
//
// Common contract:
//   GET /admin/<r>?q=&active=true|false&sort_by=&order=asc|desc&page=&page_size=
//     -> {items, page, page_size, total}  (q = ILIKE on code+name)
//   GET /admin/<r>/<code>  -> item + users_count (referenced-by count)
//   POST /admin/<r>        -> create; `code` required and immutable
//   PATCH /admin/<r>/<code>-> partial update; `code` is NOT editable
//   no DELETE — the is_active/enabled toggle is the logical delete.

import { apiFetch } from "./api";
import type {
  CacheWriteInfo,
  CatalogCurrency,
  CatalogLanguage,
  ExchangeRate,
  HostCategory,
  ImageZone,
  ImageZoneCreate,
  ImageZoneDetail,
  ImageZonePatch,
  ImageZonePatchResponse,
  ImageZoneResource,
  ImageZoneTranslation,
  ImageZoneTranslationPayload,
  NamedType,
  NamedTypeCreate,
  NamedTypeDetail,
  NamedTypePatch,
  NamedTypePatchResponse,
  NamedTypeResource,
  NamedTypeTranslation,
  NamedTypeTranslationPayload,
  Paginated,
  UserCapability,
  WithUsersCount,
} from "./types";

export interface CatalogListFilters {
  q?: string;
  active?: boolean | string;
  sort_by?: string;
  order?: string;
  page?: number;
  page_size?: number;
}

// ---------------------------------------------------------------------------
// Query keys. Invalidate with the first element (e.g. ["catalog-languages"])
// to hit every filtered/paginated variant.
// ---------------------------------------------------------------------------
export const catk = {
  languages: (f: CatalogListFilters = {}) =>
    ["catalog-languages", { ...f }] as const,
  language: (code: string) => ["catalog-language", code] as const,
  currencies: (f: CatalogListFilters = {}) =>
    ["catalog-currencies", { ...f }] as const,
  currency: (code: string) => ["catalog-currency", code] as const,
  capabilities: (f: CatalogListFilters = {}) =>
    ["catalog-capabilities", { ...f }] as const,
  capability: (code: string) => ["catalog-capability", code] as const,
  hostCategories: (f: CatalogListFilters = {}) =>
    ["catalog-host-categories", { ...f }] as const,
  hostCategory: (code: string) => ["catalog-host-category", code] as const,
  exchangeRates: (f: CatalogListFilters = {}) =>
    ["catalog-exchange-rates", { ...f }] as const,
  exchangeRate: (code: string) => ["catalog-exchange-rate", code] as const,
  // Multi-language catalogs parameterized by resource ("cuisine-types" |
  // "activity-types"). Invalidate ["catalog-cuisine-types"] to hit the list
  // variants AND every detail of that resource.
  namedTypes: (r: NamedTypeResource, f: CatalogListFilters = {}) =>
    [`catalog-${r}`, { ...f }] as const,
  namedType: (r: NamedTypeResource, code: string) =>
    [`catalog-${r}`, code] as const,
  // Translation counts fetched per list page (one GET per visible code).
  namedTypeI18n: (r: NamedTypeResource, codesKey: string) =>
    [`catalog-${r}-i18n`, codesKey] as const,
  // Image zones ("image-zones" | "restaurant-image-zones" |
  // "activity-image-zones"). Keyed by the integer id, not by code.
  // Invalidate ["catalog-image-zones"] to hit lists AND every detail.
  imageZones: (r: ImageZoneResource, f: CatalogListFilters = {}) =>
    [`catalog-${r}`, { ...f }] as const,
  imageZone: (r: ImageZoneResource, id: number) =>
    [`catalog-${r}`, id] as const,
};

// ---------------------------------------------------------------------------
// Languages — `code` is the natural PK (BCP-47) and is not editable.
// ---------------------------------------------------------------------------
export function listLanguages(f: CatalogListFilters = {}) {
  return apiFetch<Paginated<CatalogLanguage>>("/admin/languages", {
    query: { ...f },
  });
}
export function getLanguage(code: string) {
  return apiFetch<WithUsersCount<CatalogLanguage>>(
    `/admin/languages/${code}`
  );
}
export function createLanguage(body: Partial<CatalogLanguage>) {
  return apiFetch<CatalogLanguage>("/admin/languages", {
    method: "POST",
    body,
  });
}
export function updateLanguage(code: string, body: Partial<CatalogLanguage>) {
  return apiFetch<CatalogLanguage>(`/admin/languages/${code}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Currencies — `code` is the natural PK (ISO 4217) and is not editable.
// ---------------------------------------------------------------------------
export function listCurrencies(f: CatalogListFilters = {}) {
  return apiFetch<Paginated<CatalogCurrency>>("/admin/currencies", {
    query: { ...f },
  });
}
export function getCurrency(code: string) {
  return apiFetch<WithUsersCount<CatalogCurrency>>(
    `/admin/currencies/${code}`
  );
}
export function createCurrency(body: Partial<CatalogCurrency>) {
  return apiFetch<CatalogCurrency>("/admin/currencies", {
    method: "POST",
    body,
  });
}
export function updateCurrency(code: string, body: Partial<CatalogCurrency>) {
  return apiFetch<CatalogCurrency>(`/admin/currencies/${code}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// User capabilities — codes live inside users.capabilities (TEXT[]), so the
// PATCH also goes by `code` and renaming is not allowed.
// ---------------------------------------------------------------------------
export function listCapabilities(f: CatalogListFilters = {}) {
  return apiFetch<Paginated<UserCapability>>("/admin/user-capabilities", {
    query: { ...f },
  });
}
export function getCapability(code: string) {
  return apiFetch<WithUsersCount<UserCapability>>(
    `/admin/user-capabilities/${code}`
  );
}
export function createCapability(body: Partial<UserCapability>) {
  return apiFetch<UserCapability>("/admin/user-capabilities", {
    method: "POST",
    body,
  });
}
export function updateCapability(code: string, body: Partial<UserCapability>) {
  return apiFetch<UserCapability>(`/admin/user-capabilities/${code}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Host categories — lives in host_profiles (1:1); the user detail exposes
// the display `name`, the PATCH accepts the `code`.
// ---------------------------------------------------------------------------
export function listHostCategories(f: CatalogListFilters = {}) {
  return apiFetch<Paginated<HostCategory>>("/admin/host-categories", {
    query: { ...f },
  });
}
export function getHostCategory(code: string) {
  return apiFetch<WithUsersCount<HostCategory>>(
    `/admin/host-categories/${code}`
  );
}
export function createHostCategory(body: Partial<HostCategory>) {
  return apiFetch<HostCategory>("/admin/host-categories", {
    method: "POST",
    body,
  });
}
export function updateHostCategory(code: string, body: Partial<HostCategory>) {
  return apiFetch<HostCategory>(`/admin/host-categories/${code}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Exchange rates — READ-ONLY catalog: a scheduled job refreshes the rows from
// the provider (OpenExchangeRates). There are no POST/PATCH/DELETE endpoints;
// `q` searches currency_code and provider (ILIKE).
// ---------------------------------------------------------------------------
export function listExchangeRates(f: CatalogListFilters = {}) {
  return apiFetch<Paginated<ExchangeRate>>("/admin/exchange-rates", {
    query: { ...f },
  });
}
export function getExchangeRate(currencyCode: string) {
  return apiFetch<ExchangeRate>(
    `/admin/exchange-rates/${encodeURIComponent(currencyCode)}`
  );
}

// ---------------------------------------------------------------------------
// Multi-language catalogs: cuisine_types, activity_types, property_types and
// the {property,restaurant,activity}-listing-kinds share an identical
// contract; every helper takes the resource base path as first argument.
//
//   GET    /admin/<r>                      -> Paginated<NamedType>
//   GET    /admin/<r>/<code>               -> NamedTypeDetail (usage+i18n)
//   POST   /admin/<r>                      -> create (201); 409 on dupe code
//   PATCH  /admin/<r>/<code>               -> {sort_order?, enabled?, icon?, color?}
//   GET    /admin/<r>/<code>/translations  -> {items, total}
//   PUT    /admin/<r>/<code>/translations  -> bulk upsert {lang: payload}
//   DELETE /admin/<r>/<code>/translations/<lang> -> {status: "deleted"}
//
// Los writes (POST/PATCH/PUT/DELETE translations) pueden traer además
// `cache_invalidated: false` + `warnings` cuando el flush de Redis falla —
// mismo contrato que PUT /admin/embedding-migration/model.
// ---------------------------------------------------------------------------
export function listNamedTypes(
  r: NamedTypeResource,
  f: CatalogListFilters = {}
) {
  return apiFetch<Paginated<NamedType>>(`/admin/${r}`, {
    query: { ...f },
  });
}
export function getNamedType(r: NamedTypeResource, code: string) {
  return apiFetch<NamedTypeDetail>(`/admin/${r}/${encodeURIComponent(code)}`);
}
export function createNamedType(r: NamedTypeResource, body: NamedTypeCreate) {
  return apiFetch<NamedType & CacheWriteInfo>(`/admin/${r}`, {
    method: "POST",
    body,
  });
}
export function updateNamedType(
  r: NamedTypeResource,
  code: string,
  patch: NamedTypePatch
) {
  return apiFetch<NamedTypePatchResponse>(
    `/admin/${r}/${encodeURIComponent(code)}`,
    {
      method: "PATCH",
      body: patch,
    }
  );
}
export function listNamedTypeTranslations(
  r: NamedTypeResource,
  code: string
) {
  return apiFetch<{ items: NamedTypeTranslation[]; total: number }>(
    `/admin/${r}/${encodeURIComponent(code)}/translations`
  );
}
/**
 * Bulk upsert keyed by language (`{es: {...}, en: {...}}`). Only creates or
 * updates: keys absent from the body are left untouched — removing a language
 * requires DELETE .../translations/<language>.
 */
export function upsertNamedTypeTranslations(
  r: NamedTypeResource,
  code: string,
  body: Record<string, NamedTypeTranslationPayload>
) {
  return apiFetch<
    { items: NamedTypeTranslation[]; total: number } & CacheWriteInfo
  >(`/admin/${r}/${encodeURIComponent(code)}/translations`, {
    method: "PUT",
    body,
  });
}
export function deleteNamedTypeTranslation(
  r: NamedTypeResource,
  code: string,
  language: string
) {
  return apiFetch<{ status: string } & CacheWriteInfo>(
    `/admin/${r}/${encodeURIComponent(code)}/translations/${encodeURIComponent(language)}`,
    { method: "DELETE" }
  );
}

// ---------------------------------------------------------------------------
// Image zones: property / restaurant / activity image zones share an
// identical contract; every helper takes the resource base path first.
//
//   GET    /admin/<r>                      -> Paginated<ImageZone>
//   GET    /admin/<r>/<id>                 -> ImageZoneDetail (usage+i18n)
//   POST   /admin/<r>                      -> create (201); 409 on dupe name/code
//   PATCH  /admin/<r>/<id>                 -> {name?, code?, sort_order?, enabled?}
//   DELETE /admin/<r>/<id>                 -> {status: "deleted"}; 409 if in use
//   GET    /admin/<r>/<id>/translations    -> {items, total}
//   PUT    /admin/<r>/<id>/translations    -> bulk upsert {lang: payload}
//   PUT    /admin/<r>/<id>/translations/<language>   -> upsert one
//   DELETE /admin/<r>/<id>/translations/<language>   -> {status: "deleted"}
//
// La clave de ruta es el id entero (lo que referencian las imágenes), no el
// code. Estos catálogos no viajan en el blob público de /api/catalogs: los
// writes NO devuelven cache_invalidated/warnings.
// ---------------------------------------------------------------------------
export function listImageZones(
  r: ImageZoneResource,
  f: CatalogListFilters = {}
) {
  return apiFetch<Paginated<ImageZone>>(`/admin/${r}`, { query: { ...f } });
}
export function getImageZone(r: ImageZoneResource, id: number) {
  return apiFetch<ImageZoneDetail>(`/admin/${r}/${id}`);
}
export function createImageZone(r: ImageZoneResource, body: ImageZoneCreate) {
  return apiFetch<ImageZone>(`/admin/${r}`, { method: "POST", body });
}
export function updateImageZone(
  r: ImageZoneResource,
  id: number,
  patch: ImageZonePatch
) {
  return apiFetch<ImageZonePatchResponse>(`/admin/${r}/${id}`, {
    method: "PATCH",
    body: patch,
  });
}
/**
 * Borrado físico. 409 `{error, usage_count}` cuando hay imágenes usando la
 * zona: en ese caso lo correcto es desactivarla (`enabled: false`).
 */
export function deleteImageZone(r: ImageZoneResource, id: number) {
  return apiFetch<{ status: string }>(`/admin/${r}/${id}`, {
    method: "DELETE",
  });
}
export function listImageZoneTranslations(r: ImageZoneResource, id: number) {
  return apiFetch<{ items: ImageZoneTranslation[]; total: number }>(
    `/admin/${r}/${id}/translations`
  );
}
/**
 * Bulk upsert keyed by language (`{es: {...}, en: {...}}`). Only creates or
 * updates: keys absent from the body are left untouched — removing a language
 * requires DELETE .../translations/<language>.
 */
export function upsertImageZoneTranslations(
  r: ImageZoneResource,
  id: number,
  body: Record<string, ImageZoneTranslationPayload>
) {
  return apiFetch<{ items: ImageZoneTranslation[]; total: number }>(
    `/admin/${r}/${id}/translations`,
    { method: "PUT", body }
  );
}
export function deleteImageZoneTranslation(
  r: ImageZoneResource,
  id: number,
  language: string
) {
  return apiFetch<{ status: string }>(
    `/admin/${r}/${id}/translations/${encodeURIComponent(language)}`,
    { method: "DELETE" }
  );
}
