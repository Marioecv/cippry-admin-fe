// Data-access layer for /admin/property-tax-profiles (perfiles de IVA de
// alojamiento por país/región/tipo; la tabla es property_tax_profiles — hay
// otros dominios de impuestos con tablas propias). All routes require a
// superuser Bearer token (enforced by the backend).
//
// Common contract:
//   GET /admin/property-tax-profiles?q=&country_code=&admin_area_1_id=
//       &accommodation_type=&vigente=true|false&lang=&page=&page_size=
//       &sort_by=&order=
//     -> {items, page, page_size, total}  (q = ILIKE on name; rows enriched
//        with country_name / admin_area_1_* / accommodation_type_name — éste
//        último traducido según `lang`, default 'es')
//   GET /admin/property-tax-profiles/<id>?lang=
//     -> row + usage_count + overlaps (404 "No encontrado")
//   POST /admin/property-tax-profiles
//     -> row + overlaps (201); name+country_code+vat_rate_pct required.
//        409 "Vigencia ambigua" con {conflicts} cuando otro perfil de igual
//        alcance (país+región+tipo) solapa en vigencia y tiene la MISMA
//        priority; solapes con distinta priority se permiten y solo se
//        informan en `overlaps`.
//   PATCH /admin/property-tax-profiles/<id>
//     -> igual que POST; ONLY TaxProfileEditable keys (400 "Campos no
//        editables")
//   DELETE /admin/property-tax-profiles/<id>
//     -> 204; 400 when a FK blocks it (the message suggests closing vigencia)
//
// Sin `sort_by` el backend ordena country_code ASC, priority ASC (el orden
// "de especificidad" del dominio) — la UI lo conserva como default.

import { apiFetch } from "./api";
import type {
  Paginated,
  SortOrder,
  TaxProfile,
  TaxProfileCreate,
  TaxProfileDetail,
  TaxProfilePatch,
  TaxProfileSaveResponse,
  TaxProfileSortField,
} from "./types";

export interface TaxProfileListFilters {
  q?: string;
  country_code?: string; // ISO alpha-2
  admin_area_1_id?: number; // entero; valores no enteros se ignoran en el BE
  accommodation_type?: string;
  vigente?: boolean | string; // "true" | "false"
  lang?: string; // idioma de accommodation_type_name (default BE: 'es')
  sort_by?: TaxProfileSortField;
  order?: SortOrder;
  page?: number;
  page_size?: number;
}

// ---------------------------------------------------------------------------
// Query keys. Invalidate with ["tax-profiles"] to hit every filtered/paginated
// variant AND every detail.
// ---------------------------------------------------------------------------
export const taxk = {
  taxProfiles: (f: TaxProfileListFilters = {}) =>
    ["tax-profiles", { ...f }] as const,
  taxProfile: (id: string, lang?: string) =>
    ["tax-profiles", id, { lang: lang ?? "" }] as const,
};

export function listTaxProfiles(f: TaxProfileListFilters = {}) {
  return apiFetch<Paginated<TaxProfile>>("/admin/property-tax-profiles", {
    query: { ...f },
  });
}

export function getTaxProfile(id: string, lang?: string) {
  return apiFetch<TaxProfileDetail>(
    `/admin/property-tax-profiles/${encodeURIComponent(id)}`,
    { query: { lang } }
  );
}

export function createTaxProfile(body: TaxProfileCreate) {
  return apiFetch<TaxProfileSaveResponse>("/admin/property-tax-profiles", {
    method: "POST",
    body,
  });
}

export function updateTaxProfile(id: string, patch: TaxProfilePatch) {
  return apiFetch<TaxProfileSaveResponse>(
    `/admin/property-tax-profiles/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: patch,
    }
  );
}

export function deleteTaxProfile(id: string) {
  return apiFetch<void>(
    `/admin/property-tax-profiles/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
}
