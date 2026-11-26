// Shared TypeScript types for the CIPPRY admin back-office.

export type Role = "admin" | "superuser";

export interface Me {
  id: string;
  email: string;
  name: string;
  role: Role;
  is_active: boolean;
}

export interface LoginVerifyResponse {
  access_token: string;
  expires_in: number;
  absolute_expires_at: number | string; // epoch seconds or ISO datetime
}

// ---- WebAuthn ceremony payloads ----
// The backend returns SimpleWebAuthn-compatible options JSON plus an opaque
// `state` blob that must be echoed back on the verify request.
export interface WebAuthnLoginOptions {
  // PublicKeyCredentialRequestOptionsJSON, kept loose on purpose.
  options: Record<string, unknown>;
  state: string;
}

export interface WebAuthnRegisterOptions {
  // PublicKeyCredentialCreationOptionsJSON, kept loose on purpose.
  options: Record<string, unknown>;
  state: string;
}

// ---- Admin user management (superuser only) ----
export interface AdminCredential {
  id: string;
  created_at?: string;
  last_used_at?: string | null;
  device_type?: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  is_active: boolean;
  last_login: string | null;
  credentials: AdminCredential[];
}

export interface CreateAdminResponse {
  id: string;
  email: string;
  role: Role;
  enrollment_token: string;
  enrollment_expires_in: number;
}

// ---- Geographic entities ----
export interface Country {
  id: string;
  iso_code_2: string;
  iso_code_3: string | null;
  canonical_name: string;
  normalized_name: string;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
}

export interface AdminArea1 {
  id: string;
  country_id: string;
  code: string | null;
  canonical_name: string;
  normalized_name: string;
  area_type: string | null;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
}

export interface AdminArea2 {
  id: string;
  admin_area_1_id: string;
  code: string | null;
  canonical_name: string;
  normalized_name: string;
  area_type: string | null;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
}

export interface Municipality {
  id: string;
  country_id: string;
  admin_area_1_id: string | null;
  admin_area_2_id: string | null;
  code: string | null;
  canonical_name: string;
  normalized_name: string;
  municipality_type: string | null;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
}

export const PLACE_TYPES = [
  "city",
  "town",
  "village",
  "settlement",
  "district",
  "neighborhood",
  "sector",
  "metropolitan_area",
  "rural_area",
  "other",
] as const;

export type PlaceType = (typeof PLACE_TYPES)[number];

export interface Place {
  id: string;
  country_id: string;
  admin_area_1_id: string | null;
  admin_area_2_id: string | null;
  code: string | null;
  canonical_name: string;
  normalized_name: string;
  place_type: PlaceType | null;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
}

// ---- Geo structures (per-country level config consumed by the chat LLM) ----
// The PK is `country_id`; there is no surrogate `id`. `iso_code_2` and
// `country_name` come from a JOIN: they appear in GET responses but not in
// PUT/PATCH echoes, so they stay optional.
// Labels, aliases and `llm_description` live ONLY in `i18n` (one row per
// country_id + language); the structure itself carries just the flags.
export interface GeoStructureI18n {
  id: number;
  country_id: number;
  language: string; // normalized server-side to ISO 639-1 (2 letters)
  admin_area_1_label: string | null;
  admin_area_1_aliases: string[];
  admin_area_2_label: string | null;
  admin_area_2_aliases: string[];
  municipality_label: string | null;
  municipality_aliases: string[];
  place_label: string | null;
  place_aliases: string[];
  llm_description: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface GeoStructure {
  country_id: number;
  iso_code_2?: string;
  country_name?: string;
  admin_area_1_required: boolean;
  admin_area_2_enabled: boolean;
  admin_area_2_required: boolean;
  municipality_required: boolean;
  place_enabled: boolean;
  place_required: boolean;
  // Server-side notices, e.g. "Sin etiquetas i18n…" on a PUT without i18n.
  warnings?: string[];
  created_at?: string;
  updated_at?: string;
  i18n: GeoStructureI18n[];
}

// Writable fields accepted by PUT (upsert) and PATCH (partial update): ONLY
// the structural flags — labels/aliases/llm_description go through
// PUT /structures/{country_id}/i18n instead.
// Declared as a `type` (not `interface`) so it satisfies the index-signature
// constraint of diffPatch().
export type GeoStructurePayload = {
  admin_area_1_required: boolean;
  admin_area_2_enabled: boolean;
  admin_area_2_required: boolean;
  municipality_required: boolean;
  place_enabled: boolean;
  place_required: boolean;
};

/**
 * Body for PUT /admin/geo/structures/{country_id}/i18n (upsert by language).
 * `admin_area_1_label` and `municipality_label` are required (400 if missing).
 */
export interface GeoStructureI18nPayload {
  language: string;
  admin_area_1_label: string | null;
  admin_area_1_aliases: string[];
  admin_area_2_label: string | null;
  admin_area_2_aliases: string[];
  municipality_label: string | null;
  municipality_aliases: string[];
  place_label: string | null;
  place_aliases: string[];
  llm_description: string | null;
}

// ---- Geo prompt texts (per-language overrides of the extraction prompt) ----
// A missing row means the repo default (es) is used; deleting the row reverts
// to the default. Bodies may contain `{placeholder}` tokens (`{label}`,
// `{country}`, `{fields}`, `{missing}`, `{names}`, `{a}`, `{b}`) that the
// backend fills at runtime — they must survive edits.
export interface GeoPromptText {
  key: string; // e.g. "prompt_header", "level_descriptions.admin_area_1"
  language: string; // ISO 639-1
  body: string;
  updated_at: string;
}

/** Response of GET /admin/geo/prompt-texts/keys (catalog of editable keys). */
export interface GeoPromptTextKeys {
  keys: string[];
  sections: Record<string, string[]>;
}

// ---- Geo macro location rules (location_alias -> macro_location) ----
// Partitioned by (country, admin1); today everything is country='Chile',
// admin1='*'. There is NO surrogate id: the PK is the whole tuple, so
// PATCH/DELETE address the row by its four key values as URL-encoded path
// segments, and PATCH can rename PK members by sending the NEW values in the
// body. The backend normalizes writes (alias: lower+collapsed spaces; macro:
// spaces/hyphens -> '_'; country/admin1/semantic_label: trim only).
export const MACRO_RULE_SORT_FIELDS = [
  "country",
  "admin1",
  "macro_location",
  "location_alias",
  "semantic_label",
  "created_at",
  "updated_at",
] as const;
export type MacroRuleSortField = (typeof MACRO_RULE_SORT_FIELDS)[number];

export interface GeoMacroLocationRule {
  country: string;
  admin1: string; // "*" when the macro applies to every region
  macro_location: string;
  location_alias: string;
  semantic_label: string;
  created_at: string | null;
  updated_at: string | null;
}

/** The four PK members that identify a rule row in PATCH/DELETE paths. */
export type GeoMacroRuleKey = Pick<
  GeoMacroLocationRule,
  "country" | "admin1" | "macro_location" | "location_alias"
>;

/** PATCH body: any subset of writable fields carrying their NEW values. */
export type GeoMacroRulePatch = Partial<{
  country: string;
  admin1: string;
  macro_location: string;
  location_alias: string;
  semantic_label: string;
}>;

/**
 * PATCH echo: the updated row plus `orphaned_properties` (>0 when the macro
 * was renamed and properties still reference the old name).
 */
export interface GeoMacroRulePatchResponse extends GeoMacroLocationRule {
  orphaned_properties?: number;
}

export interface GeoMacroRuleDeleteResponse {
  deleted: GeoMacroLocationRule;
  orphaned_properties: number;
}

/** Row of GET /admin/geo/macro-location-rules/macros (summary, unpaginated). */
export interface GeoMacroSummary {
  country: string;
  admin1: string;
  macro_location: string;
  semantic_label: string;
  aliases: string[];
  properties_count: number;
}

// ---- Paginated list envelope ----
export interface Paginated<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
}

export const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;

// ---- Properties (moderation console) ----
export const ADMIN_STATUSES = ["approved", "under_review", "hidden"] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

// `listing_kind` clasifica la naturaleza del listing; es un campo interno
// que asigna el equipo (no lo elige el host). Sus valores son los codes del
// catálogo /admin/property-listing-kinds: el PATCH rechaza con 400
// ("listing_kind inválido: ...") un code inexistente o deshabilitado, salvo
// que sea el valor actual. La columna es NOT NULL DEFAULT 'standard' — en
// registros cacheados antiguos se puede asumir 'standard'.
export const DEFAULT_LISTING_KIND = "standard";

export type OutboxStatus = "pending" | "processing" | "failed" | null;

export const PROPERTY_SORT_FIELDS = [
  "created_at",
  "updated_at",
  "title",
  "price",
  "admin_status",
  "listing_kind",
  "overall_rating",
] as const;
export type PropertySortField = (typeof PROPERTY_SORT_FIELDS)[number];

export type SortOrder = "asc" | "desc";

export interface PropertyListItem {
  id: string;
  user_id: string | null;
  title: string;
  type: string | null;
  city: string | null;
  region: string | null;
  street: string | null;
  // Display strings resolved server-side (the list returns these, not the
  // raw city/region columns).
  city_display: string | null;
  region_display: string | null;
  country_display: string | null;
  // Canonical gazetteer names + derived search fields (LIST_COLUMNS).
  destination_display: string | null;
  macro_locations: string[] | null;
  country_name: string | null;
  admin_area_1_name: string | null;
  admin_area_2_name: string | null;
  municipality_name: string | null;
  place_name: string | null;
  price: number | null;
  currency_code: string | null;
  overall_rating: number | null;
  reviews_count: number | null;
  country_id: number | null;
  admin_area_1_id: number | null;
  admin_area_2_id: number | null;
  municipality_id: number | null;
  place_id: number | null;
  host_name: string | null;
  host_email: string | null;
  images_count: number;
  admin_status: AdminStatus;
  listing_kind: string;
  // Nullable: null = sin tier comercial. Code de /admin/property-listing-tiers.
  listing_tier: string | null;
  admin_notes: string | null;
  reviewed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface PropertyImage {
  id: string;
  url: string;
  order: number | null;
  zone: string | null;
}

export interface PropertyStats {
  reservations_count: number;
  reviews_count_db: number;
  outbox_status: OutboxStatus;
}

/**
 * Full property row. Only the fields the console reads/edits are typed; the
 * backend returns the whole row so unknown columns stay accessible via the
 * index signature.
 */
export interface PropertyDetail extends Record<string, unknown> {
  id: string;
  user_id: string | null;

  title: string;
  description: string;
  area_description: string;
  area_description_display: string;
  destination_display: string;
  rule_notes: string | null;
  how_to_get_there: string | null;
  climate_description: string | null;

  street: string;
  number: string;
  unit: string | null;
  commune: string | null;
  commune_display: string | null;
  city: string;
  city_display: string;
  region: string;
  region_display: string;
  country: string;
  country_display: string;

  country_id: number | null;
  admin_area_1_id: number | null;
  admin_area_2_id: number | null;
  municipality_id: number | null;
  place_id: number | null;
  macro_locations: string[] | null;
  latitude: number | null;
  longitude: number | null;

  price: number | null;
  currency_code: string;
  time_zone: string;
  min_stay_nights: number;
  max_stay_nights: number;

  rooms: number;
  bathrooms: number;
  beds: number;
  tvs: number;
  capacity: number;
  max_adults: number;
  max_children: number;
  max_infants: number;

  type: string;
  amenities: string[] | null;
  property_rules: string[] | null;

  overall_rating: number | null;
  reviews_count: number;
  created_at: string | null;
  updated_at: string | null;

  admin_status: AdminStatus;
  listing_kind: string;
  // Nullable: null = sin tier comercial. Code de /admin/property-listing-tiers.
  listing_tier: string | null;
  admin_notes: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;

  host_name: string | null;
  host_email: string | null;
  host_phone: string | null;
  host_is_active: boolean | null;

  images: PropertyImage[];
  stats: PropertyStats;
}

/** Whitelist accepted by PATCH /admin/properties/{id}. */
export const PROPERTY_EDITABLE_FIELDS = [
  "title",
  "description",
  "area_description",
  "area_description_display",
  "destination_display",
  "rule_notes",
  "how_to_get_there",
  "climate_description",
  "street",
  "number",
  "unit",
  "commune",
  "commune_display",
  "city",
  "city_display",
  "region",
  "region_display",
  "country",
  "country_display",
  "country_id",
  "admin_area_1_id",
  "admin_area_2_id",
  "municipality_id",
  "place_id",
  "latitude",
  "longitude",
  "macro_locations",
  "price",
  "currency_code",
  "time_zone",
  "min_stay_nights",
  "max_stay_nights",
  "rooms",
  "bathrooms",
  "beds",
  "tvs",
  "capacity",
  "max_adults",
  "max_children",
  "max_infants",
  "type",
  "amenities",
  "property_rules",
  "listing_kind",
  "listing_tier",
] as const;

export type PropertyEditableField = (typeof PROPERTY_EDITABLE_FIELDS)[number];

export type PropertyPatch = Partial<
  Record<PropertyEditableField, string | number | string[] | null>
>;

export interface ModerationPatch {
  admin_status: AdminStatus;
  admin_notes?: string;
}

export interface ReindexResponse {
  property_id: string;
  op: "upsert" | "delete";
}

// ---- Service users (guests / hosts) ----
export const USER_TYPES = ["guest", "host", "admin"] as const;
export type UserType = (typeof USER_TYPES)[number];

export const USER_SORT_FIELDS = [
  "created_at",
  "last_login",
  "name",
  "email",
  "rating",
  "number_of_reviews",
] as const;
export type UserSortField = (typeof USER_SORT_FIELDS)[number];

export interface ServiceUserListItem {
  id: string;
  name: string;
  last_names: string | null;
  email: string;
  phone: string | null;
  user_type: string | null;
  // Display name legible (COALESCE 'Cippry'), igual que en el detalle.
  host_category: string;
  is_host: boolean;
  is_active: boolean;
  verified_email: boolean;
  verified_phone: boolean;
  gov_id_verified: boolean;
  rating: number | null;
  number_of_reviews: number | null;
  properties_count: number;
  suspended_at: string | null;
  suspension_reason: string | null;
  last_login: string | null;
  created_at: string | null;
  // País y residencia geoestructurada (FKs al gazetteer).
  country_id: number | null;
  place_id: number | null;
  municipality_id: number | null;
  admin_area_2_id: number | null;
  admin_area_1_id: number | null;
  // Consentimientos legales declarados en el registro.
  accepts_terms: boolean | null;
  accepts_privacy_policy: boolean | null;
  declared_adult: boolean | null;
}

export interface ServiceUserStats {
  properties_count: number;
  properties_not_approved: number;
  reservations_count: number;
}

/** Resolved geo names for the user's residence FKs (GET /admin/users/:id). */
export interface ServiceUserGeo {
  country_name: string | null;
  place_display: string | null; // e.g. "Providencia, Santiago, RM"
  municipality_display: string | null;
  admin_area_2_display: string | null;
  admin_area_1_display: string | null;
}

/** Never contains password_hash / google_id / facebook_id (API strips them). */
export interface ServiceUserDetail extends Record<string, unknown> {
  id: string;
  name: string;
  last_names: string | null;
  email: string;
  phone: string | null;
  bio: string | null;
  profile_picture: string | null;
  birthdate: string | null;
  location: string | null;
  preferred_language: string | null;
  preferred_currency: string | null;
  // Codes de user_capabilities; el BE los valida contra el catálogo activo.
  capabilities: string[];
  user_type: string | null;
  // Display name legible (COALESCE 'Cippry'); el PATCH espera el `code`.
  host_category: string;
  is_host: boolean;
  is_active: boolean;
  verified_email: boolean;
  verified_phone: boolean;
  gov_id_verified: boolean;
  email_notifications_enabled: boolean;
  admin_notes: string | null;
  suspended_at: string | null;
  suspension_reason: string | null;
  rating: number | null;
  number_of_reviews: number | null;
  last_login: string | null;
  created_at: string | null;
  updated_at: string | null;
  // País y residencia geoestructurada (FKs al gazetteer; null las limpia).
  country_id: number | null;
  place_id: number | null;
  municipality_id: number | null;
  admin_area_2_id: number | null;
  admin_area_1_id: number | null;
  // Consentimientos legales declarados en el registro.
  accepts_terms: boolean | null;
  accepts_privacy_policy: boolean | null;
  declared_adult: boolean | null;
  host_profile: Record<string, unknown> | null;
  stats: ServiceUserStats;
  // Breadcrumbs legibles de los FKs geo (solo en GET /:id).
  geo: ServiceUserGeo | null;
}

/** Whitelist accepted by PATCH /admin/users/{id}. */
export const USER_EDITABLE_FIELDS = [
  "name",
  "last_names",
  "email",
  "phone",
  "bio",
  "profile_picture",
  "birthdate",
  "location",
  "preferred_language",
  "preferred_currency",
  "capabilities",
  "user_type",
  "host_category",
  "is_host",
  "verified_email",
  "verified_phone",
  "gov_id_verified",
  "email_notifications_enabled",
  "admin_notes",
  "country_id",
  "place_id",
  "municipality_id",
  "admin_area_2_id",
  "admin_area_1_id",
  "accepts_terms",
  "accepts_privacy_policy",
  "declared_adult",
] as const;

export type UserEditableField = (typeof USER_EDITABLE_FIELDS)[number];

export type ServiceUserPatch = Partial<
  Record<UserEditableField, string | number | boolean | string[] | null>
>;

export interface UserStatusPatch {
  is_active: boolean;
  suspension_reason?: string;
}

export interface UserPropertySummary {
  id: string;
  title: string;
  city: string | null;
  region: string | null;
  admin_status: AdminStatus;
  price: number | null;
  created_at: string | null;
}

// ---- Destinations (derived data feeding the search engine) ----
// The PK is the `destination_display` text itself; the backend derives it from
// the geographic IDs, so it is never written by hand. Renaming = changing IDs.
export const DESTINATION_SORT_FIELDS = [
  "destination_display",
  "destination_structure",
  "created_at",
  "updated_at",
] as const;
export type DestinationSortField = (typeof DESTINATION_SORT_FIELDS)[number];

// Level names for each destination_structure bitmask position, resolved
// server-side from the destination country's geo-structure i18n. Optional:
// the backend may not send it yet, and any label can be null — the FE falls
// back to generic Spanish names per position.
export interface DestinationStructureLabels {
  place?: string | null;
  municipality?: string | null;
  admin_area_2?: string | null;
  admin_area_1?: string | null;
  country?: string | null;
}

export interface Destination {
  destination_display: string;
  destination_for: string | null;
  fa_icon: string | null;
  fa_style: string | null;
  fa_color: string | null; // hex without '#'
  country_id: number | null;
  admin_area_1_id: number | null;
  admin_area_2_id: number | null;
  municipality_id: number | null;
  place_id: number | null;
  // DB-generated bitmask, positional: place,municipality,admin_area_2,
  // admin_area_1,country (e.g. "1,1,0,1,1"). Read-only.
  destination_structure: string | null;
  destination_structure_labels?: DestinationStructureLabels | null;
  created_at: string | null;
  updated_at: string | null;
  properties_count: number;
  outbox_status: OutboxStatus;
}

export interface DestinationDetail extends Destination {
  country_name: string | null;
  admin_area_1_name: string | null;
  admin_area_2_name: string | null;
  municipality_name: string | null;
  place_name: string | null;
  // The display the row *should* have given its IDs (null if underivable).
  canonical_display: string | null;
  canonical_display_error: string | null;
}

export interface DestinationProperty {
  id: string;
  user_id: string | null;
  title: string;
  type: string | null;
  admin_status: AdminStatus;
  price: number | null;
  currency_code: string | null;
  city_display: string | null;
  region_display: string | null;
  country_display: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface DestinationCreateBody {
  country_id: number;
  admin_area_1_id: number;
  admin_area_2_id?: number | null;
  municipality_id?: number | null;
  place_id?: number | null;
  destination_for?: string;
  fa_icon?: string;
  fa_style?: string;
  fa_color?: string;
}

/** PATCH /admin/destinations/<display> accepts only the editorial fields. */
export type DestinationPatch = Partial<
  Pick<Destination, "destination_for" | "fa_icon" | "fa_style" | "fa_color">
>;

export interface DestinationRenameBody {
  country_id?: number | null;
  admin_area_1_id?: number | null;
  admin_area_2_id?: number | null;
  municipality_id?: number | null;
  place_id?: number | null;
  merge?: boolean;
}

export interface DestinationRenameResponse {
  destination: Destination;
  renamed_from: string;
  merged: boolean;
  properties_updated: string[];
}

// ---- Administrable catalogs (/admin/catalogs/*, superuser only) ----
// `code` is the natural PK for languages/currencies (not editable via PATCH);
// capabilities use a surrogate `id` because codes stay frozen once assigned
// to `users.capabilities` (retire + create instead of rename).

/** BCP-47-ish code: ^[a-z]{2,3}(-[A-Z]{2})?$ — 'es', 'es-CL', 'en-US'. */
export interface CatalogLanguage {
  code: string;
  name: string;
  native_name: string;
  llm_language: string;
  rtl: boolean;
  enabled: boolean;
}

/** ISO 4217 code (3 uppercase letters); decimals is an integer 0–4. */
export interface CatalogCurrency {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  enabled: boolean;
}

/** code: ^[A-Z][A-Z0-9_]{0,49}$ */
export interface UserCapability {
  id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

/** Same shape as user_capabilities; backs users.host_category (host_profiles). */
export type HostCategory = UserCapability;

/** GET /admin/<catalog>/<code> adds the number of users referencing it. */
export type WithUsersCount<T> = T & { users_count: number };

// ---- Exchange rates (/admin/exchange-rates, READ-ONLY) ----
// A scheduled job refreshes the table from the provider (OpenExchangeRates);
// there are no write endpoints. `rate_from_usd` is NUMERIC(20,8): crypto
// rates need up to 8 decimals — never round to 2 for display.
export const EXCHANGE_RATE_SORT_FIELDS = [
  "currency_code",
  "rate_from_usd",
  "provider",
  "provider_timestamp",
  "fetched_at",
  "updated_at",
] as const;
export type ExchangeRateSortField = (typeof EXCHANGE_RATE_SORT_FIELDS)[number];

export interface ExchangeRate {
  currency_code: string; // ISO 4217
  rate_from_usd: number; // NUMERIC(20,8): units of currency per 1 USD
  provider: string;
  provider_timestamp: string | null;
  fetched_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

// ---- host_profiles (1:1 LAZY con users) ----
// La fila solo existe si el usuario editó su perfil de host o un admin la
// upserteó. GET devuelve `{"host_profile": null}` cuando no hay fila.

/** Entrada de `host_profiles.languages` (JSONB): [{code, level, note}]. */
export interface HostProfileLanguage {
  code: string; // FK a languages.code
  level: string | null;
  note: string | null;
}

/** Fila de host_profiles + `host_category_name` del JOIN con host_categories. */
export interface HostProfile {
  id: string;
  user_id: string;
  last_name: string | null;
  public_name: string | null;
  pronouns: string | null;
  headline: string | null;
  is_experienced_host: boolean;
  profession: string | null;
  about_me: string | null;
  languages: HostProfileLanguage[] | null;
  interests: string[];
  interests_other: string | null;
  host_category: string; // code
  host_category_name: string | null; // name legible (JOIN)
  response_time: string | null;
  interaction_style: string | null;
  house_tips: string | null;
  communication_method: string | null;
  timezone: string | null;
  contact_hours_start: string | null; // HH:MM o HH:MM:SS
  contact_hours_end: string | null;
  expectations: string | null;
  fun_facts: string[];
  created_at: string | null;
  updated_at: string | null;
}

/** GET /admin/users/<id>/host-profile — null cuando no hay fila (lazy). */
export interface HostProfileResponse {
  host_profile: HostProfile | null;
}

/** Whitelist del PATCH /admin/users/<id>/host-profile (upsert).
 *  Campo ausente = intacto; `null` explícito limpia (languages incluido). */
export interface HostProfilePatch {
  last_name?: string | null;
  public_name?: string | null;
  pronouns?: string | null;
  headline?: string | null;
  is_experienced_host?: boolean;
  profession?: string | null;
  about_me?: string | null;
  languages?: HostProfileLanguage[] | null;
  interests?: string[];
  interests_other?: string | null;
  host_category?: string | null; // code; validado contra host_categories activas
  response_time?: string | null;
  interaction_style?: string | null;
  house_tips?: string | null;
  communication_method?: string | null;
  timezone?: string | null;
  contact_hours_start?: string | null;
  contact_hours_end?: string | null;
  expectations?: string | null;
  fun_facts?: string[];
}

// ---- /admin/host-profiles (maintainer over the same host_profiles table) ----
// The list joins users so `name`/`email` arrive read-only; GET /<user_id>
// wraps the row as {"host_profile": {...}|null} (same lazy contract as the
// per-user endpoint) and PATCH upserts returning the bare row.

export const HOST_PROFILE_SORT_FIELDS = [
  "created_at",
  "updated_at",
  "public_name",
  "host_category",
] as const;
export type HostProfileSortField = (typeof HOST_PROFILE_SORT_FIELDS)[number];

/** Item of GET /admin/host-profiles: full row + JOIN fields from users. */
export interface HostProfileListItem extends HostProfile {
  name: string; // users.name — read-only
  email: string; // users.email — read-only
}

// ---- Embedding migration & scheduled job gates (ops) ----
// GET /admin/embedding-migration, PUT /admin/embedding-migration/model,
// GET /admin/job-schedule, PUT /admin/job-schedule/{job_name}.
// All superuser-only.
export type EmbeddingMigrationPhase = "idle" | "B" | "C" | "unknown";

export interface EmbeddingMigrationStatus {
  key: string;
  status_vector: string;
  active_model: string;
  new_model_required: string;
  dims: number;
  // "idle" when active_model == new_model_required; "B"/"C" while the job
  // copies vectors / re-embeds with the new model; "unknown" = unexpected.
  phase: EmbeddingMigrationPhase;
  // True while the job lock is fresh (locked_at within ±15 min).
  job_running: boolean;
  locked_at: string | null;
  last_error: string | null;
  updated_at: string;
}

/**
 * PUT /admin/embedding-migration/model echo: the full status row plus
 * `unchanged` (requested model was already required — a no-op), `model_check`
 * ("unverified" when OpenAI could not be reached but the change was confirmed),
 * `cache_invalidated` (false means the Redis blob must be deleted by hand) and
 * `warnings` to surface to the user.
 */
export interface EmbeddingModelUpdate extends EmbeddingMigrationStatus {
  unchanged?: boolean;
  model_check?: "ok" | "unverified";
  cache_invalidated?: boolean;
  warnings?: string[];
}

/** 409 body of PUT .../model: resend the same PUT with `confirm: true`. */
export interface EmbeddingModelConflict {
  error?: string;
  detail?: string;
  requires_confirmation?: boolean;
}

export interface JobScheduleItem {
  job_name: string;
  enabled: boolean;
  interval_minutes: number;
  last_run_at: string | null;
  updated_at: string;
}

/** PUT body: both fields optional, but at least one required by the API. */
export interface JobSchedulePatch {
  enabled?: boolean;
  interval_minutes?: number;
}

// ---- Multi-language catalogs: cuisine_types & activity_types ----
// Identical contract parameterized by base path (/admin/cuisine-types,
// /admin/activity-types). `code` is a slug ^[a-z0-9_]{1,50}$ — the natural
// PK, immutable (renaming is rejected with 400; there is no DELETE, the
// `enabled` toggle is the logical delete). Display text lives in the nested
// /<code>/translations sub-resource keyed by languages.code as-is
// ('es', 'en', 'es-CL' — do NOT normalize in the FE).
// property-types usa el mismo contrato y además acepta `translations` inline
// en POST/PATCH (upsert atómico junto con la fila).
// Los listing kinds (properties/restaurants/activities.listing_kind) también
// comparten el contrato: `translations` opcional en el POST y PUT bulk del
// sub-recurso para editar.
export type ListingKindResource =
  | "property-listing-kinds"
  | "restaurant-listing-kinds"
  | "activity-listing-kinds";

// Tiers comerciales (gold, premium, elite…): mismo contrato que los kinds.
// A diferencia del kind, `listing_tier` es NULLABLE — null = sin tier.
export type ListingTierResource =
  | "property-listing-tiers"
  | "restaurant-listing-tiers"
  | "activity-listing-tiers";

export type NamedTypeResource =
  | "cuisine-types"
  | "activity-types"
  | "property-types"
  | ListingKindResource
  | ListingTierResource;

export const NAMED_TYPE_SORT_FIELDS = [
  "code",
  "sort_order",
  "created_at",
  "updated_at",
] as const;
export type NamedTypeSortField = (typeof NAMED_TYPE_SORT_FIELDS)[number];

/** Row of GET /admin/<r> (list). `translations` viene embebido en el listado
 *  (bulk por ítem) para poblar dropdowns por idioma sin N+1.
 *  `icon`/`color` son metadata visual POR ÍTEM (no por idioma: viven fuera
 *  de `translations`): `icon` = nombre de icono Lucide en kebab-case
 *  (^[a-z0-9-]{1,50}$) y `color` = hex CSS CON '#' (^#[0-9a-fA-F]{3,8}$ —
 *  a diferencia del `fa_color` de destinations, que va sin '#'). El backend
 *  serializa null explícito cuando no hay valor. */
export interface NamedType {
  code: string;
  sort_order: number;
  enabled: boolean;
  icon: string | null;
  color: string | null;
  created_at: string | null;
  updated_at: string | null;
  translations?: NamedTypeTranslation[];
}

export interface NamedTypeTranslation {
  language: string;
  display_name: string;
  description: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/** GET /admin/<r>/<code>: the row plus referenced-by count + translations. */
export interface NamedTypeDetail extends NamedType {
  // restaurants.cuisine_type / activities.activity_type rows using the code.
  usage_count: number;
  translations: NamedTypeTranslation[];
}

export interface NamedTypeCreate {
  code: string;
  sort_order?: number;
  enabled?: boolean;
  icon?: string | null;
  color?: string | null;
  // Only property-types accepts it: atomic upsert of translations in the
  // same POST (a missing/disabled language rolls back the whole create).
  translations?: Record<string, NamedTypeTranslationPayload>;
}

/**
 * Campos extra que devuelven los writes que invalidan la caché pública del
 * catálogo: `cache_invalidated: false` (normalmente con `warnings`) significa
 * que el flush de Redis falló y requiere intervención manual — mismo contrato
 * que PUT /admin/embedding-migration/model. Mostrar `warnings` al usuario.
 */
export interface CacheWriteInfo {
  cache_invalidated?: boolean;
  warnings?: string[];
}

/**
 * PATCH body: `code` is immutable (400 "Campos no editables"). Solo se tocan
 * los campos enviados; `null` explícito limpia `icon`/`color`. `translations`
 * is only accepted by property-types; the other resources upsert them via
 * PUT /<code>/translations instead.
 */
export type NamedTypePatch = Partial<
  Pick<NamedType, "sort_order" | "enabled" | "icon" | "color">
> & { translations?: Record<string, NamedTypeTranslationPayload> };

/**
 * PATCH echo (property-types): the updated row; `translations` is present
 * when they were upserted and `usage_count` when the row ended disabled.
 */
export interface NamedTypePatchResponse extends NamedType, CacheWriteInfo {
  usage_count?: number;
  translations?: NamedTypeTranslation[];
}

export interface NamedTypeTranslationPayload {
  display_name: string;
  description?: string | null;
}

// ---- Image zones: property / restaurant / activity image zones ----
// Tres catálogos con contrato IDÉNTICO entre sí, parameterizado por base path
// (/admin/image-zones, /admin/restaurant-image-zones,
// /admin/activity-image-zones). A diferencia de los NamedType*:
//   - la clave de ruta es `id` (entero), no `code`: es lo que referencian las
//     imágenes, así que query keys y URLs van por id;
//   - `code` es un atributo más — nullable y EDITABLE (nadie lo referencia por
//     texto); `null` o "" en el PATCH limpia la columna;
//   - `name` es el fallback legacy en español (NOT NULL UNIQUE) que todavía
//     leen algunas vistas del backend: conviene mantenerlo igual a la
//     traducción `es`;
//   - sí existe DELETE (409 con `usage_count` cuando hay imágenes usándola);
//   - no hay icon/color ni created_at/updated_at en la tabla padre, y estos
//     catálogos NO viajan en el blob público de /api/catalogs (los writes no
//     devuelven cache_invalidated/warnings).
// El texto visible vive en el sub-recurso /<id>/translations, keyed por
// languages.code tal cual ('es', 'en', 'es-CL' — NO normalizar en el FE).
export type ImageZoneResource =
  | "image-zones"
  | "restaurant-image-zones"
  | "activity-image-zones";

export const IMAGE_ZONE_SORT_FIELDS = [
  "sort_order",
  "id",
  "code",
  "name",
] as const;
export type ImageZoneSortField = (typeof IMAGE_ZONE_SORT_FIELDS)[number];

/** Row of GET /admin/<r> (list). `translations` viene embebido en el listado
 *  (bulk por ítem) para poblar dropdowns por idioma sin N+1. */
export interface ImageZone {
  // Identidad estable: es lo que referencian las imágenes.
  id: number;
  // Fallback legacy en español, NOT NULL UNIQUE.
  name: string;
  // Slug ^[a-z0-9_]{1,50}$, UNIQUE, nullable y editable.
  code: string | null;
  sort_order: number;
  enabled: boolean;
  translations?: ImageZoneTranslation[];
}

/** `display_name` es el ÚNICO campo traducible (no hay description). */
export interface ImageZoneTranslation {
  zone_id: number;
  language: string;
  display_name: string;
  created_at?: string | null;
  updated_at?: string | null;
}

/** GET /admin/<r>/<id>: la fila más el conteo de imágenes que la referencian
 *  y sus traducciones. */
export interface ImageZoneDetail extends ImageZone {
  usage_count: number;
  translations: ImageZoneTranslation[];
}

/**
 * POST body. `name` es opcional SOLO si se mandan `translations`: el backend
 * lo deriva de la `es` (o de la primera). Sin ninguna de las dos cosas -> 400.
 * Las traducciones inline se insertan en la misma transacción: si un idioma no
 * existe en `languages`, se revierte también el alta de la zona.
 */
export interface ImageZoneCreate {
  name?: string;
  code?: string | null;
  sort_order?: number;
  enabled?: boolean;
  translations?: Record<string, ImageZoneTranslationPayload>;
}

/**
 * PATCH body: cualquier subconjunto. `name` no puede quedar vacío; `code: null`
 * o `""` limpia la columna. Un campo no soportado devuelve 400 "Campos no
 * editables: [...]"; body vacío -> 400 "Nada que actualizar".
 */
export type ImageZonePatch = Partial<
  Pick<ImageZone, "name" | "code" | "sort_order" | "enabled">
> & { translations?: Record<string, ImageZoneTranslationPayload> };

/** PATCH echo: la fila actualizada; `usage_count` viene cuando quedó
 *  `enabled: false`. */
export interface ImageZonePatchResponse extends ImageZone {
  usage_count?: number;
}

export interface ImageZoneTranslationPayload {
  display_name: string;
}

// ---- Property tax profiles (/admin/property-tax-profiles) ----
// Perfiles de IVA de alojamiento resueltos por el motor de reservas según
// especificidad: country_code (requerido) + admin_area_1_id y
// accommodation_type opcionales (NULL = "todo el país" / "todos los tipos");
// `priority` desempata (menor = más específico). La vigencia la define
// effective_from/effective_to (effective_to NULL = abierta); un perfil
// "cerrado" no se borra, se le pone effective_to en el pasado. El listado
// viene enriquecido por JOIN (country_name, admin_area_1_*,
// accommodation_type_name — éste traducido según `?lang=`, default 'es'):
// son read-only, NO van en POST/PATCH.
export const TAX_PROFILE_SORT_FIELDS = [
  "name",
  "country_code",
  "priority",
  "vat_rate_pct",
  "effective_from",
  "created_at",
] as const;
export type TaxProfileSortField = (typeof TAX_PROFILE_SORT_FIELDS)[number];

/** Row of GET /admin/property-tax-profiles (list and detail share this shape). */
export interface TaxProfile {
  id: string; // uuid
  name: string;
  country_code: string; // ISO alpha-2, el backend lo uppercea
  country_name: string | null;
  admin_area_1_id: number | null;
  admin_area_1_name: string | null;
  admin_area_1_code: string | null;
  accommodation_type: string | null; // code de property-types; null = todos
  // Display name traducido (property_type_translations) según `?lang=`;
  // null si el tipo no tiene traducción — mostrar el code crudo.
  accommodation_type_name: string | null;
  priority: number;
  vat_rate_pct: number;
  taxed_nights: boolean;
  taxed_cleaning: boolean;
  taxed_guest_fee: boolean;
  taxed_host_fee: boolean;
  effective_from: string; // "YYYY-MM-DD"
  effective_to: string | null; // null = vigencia abierta
  created_at: string | null;
}

/**
 * Perfil con el mismo alcance (country_code + admin_area_1_id +
 * accommodation_type) y vigencia solapada. El detalle y los ecos de
 * POST/PATCH los exponen en `overlaps`; cuando además empatan en `priority`
 * — el único caso irresoluble para el motor — el write se rechaza con 409 y
 * los mismos perfiles viajan en `conflicts`.
 */
export interface TaxProfileOverlap {
  id: string;
  name: string;
  priority: number;
  effective_from: string;
  effective_to: string | null;
}

/** GET /admin/property-tax-profiles/<id> adds the referenced-by count. */
export interface TaxProfileDetail extends TaxProfile {
  usage_count: number; // property_pricing rows referencing the profile
  overlaps?: TaxProfileOverlap[];
}

/** Echo de POST/PATCH: la fila guardada + los overlaps informativos. */
export interface TaxProfileSaveResponse extends TaxProfile {
  overlaps?: TaxProfileOverlap[];
}

/** Cuerpo del 409 "Vigencia ambigua" de POST/PATCH. */
export interface TaxProfileConflictBody {
  error?: string;
  conflicts?: TaxProfileOverlap[];
}

/**
 * Whitelist del PATCH (declarado como `type` — no `interface` — para que
 * satisfaga la restricción de índice de diffPatch()). Cualquier otra clave
 * (id, created_at, los *_name enriquecidos) es rechazada con 400
 * "Campos no editables". `null` explícito limpia admin_area_1_id /
 * accommodation_type / effective_to.
 */
export type TaxProfileEditable = {
  name: string;
  country_code: string;
  admin_area_1_id: number | null;
  accommodation_type: string | null;
  priority: number;
  vat_rate_pct: number;
  taxed_nights: boolean;
  taxed_cleaning: boolean;
  taxed_guest_fee: boolean;
  taxed_host_fee: boolean;
  effective_from: string;
  effective_to: string | null;
};

export type TaxProfilePatch = Partial<TaxProfileEditable>;

/**
 * POST body: solo name, country_code y vat_rate_pct son requeridos; el resto
 * cae en defaults del schema (priority=100, taxed_*=true, effective_from=hoy,
 * admin_area_1_id/accommodation_type/effective_to=null).
 */
export type TaxProfileCreate = Pick<
  TaxProfileEditable,
  "name" | "country_code" | "vat_rate_pct"
> &
  Partial<TaxProfileEditable>;

// ---- Introspección del schema (/admin/schema) ----
// Vista de SOLO LECTURA sobre los catálogos de Postgres (pg_class,
// pg_attribute, pg_constraint, pg_index): expone metadata — nunca las filas —
// y no tiene contraparte de escritura. El único `schema` permitido es
// "public"; cualquier otro valor responde 400.
export type SchemaTableKind =
  | "table"
  | "partitioned_table"
  | "view"
  | "materialized_view"
  | "foreign_table";

/**
 * Fila del listado. `rows_estimate` es el estimado del planner
 * (pg_class.reltuples), NO un COUNT(*): llega null cuando la tabla nunca pasó
 * por ANALYZE. `comment` hoy es null en toda la base (no hay COMMENT ON).
 */
export interface SchemaTableSummary {
  schema: string;
  table: string;
  kind: SchemaTableKind;
  rows_estimate: number | null;
  comment: string | null;
  columns_count: number;
  foreign_keys_count: number; // FK salientes (esta tabla -> otras)
  referenced_by_count: number; // FK entrantes (otras -> esta tabla)
}

export interface SchemaTablesResponse {
  schema: string;
  items: SchemaTableSummary[];
  total: number;
}

/**
 * `position` es el attnum de Postgres: puede tener huecos si alguna columna
 * fue eliminada, así que sirve como dato, no como índice. `enum_values` solo
 * viene poblado cuando type_kind === "enum".
 */
export interface SchemaColumn {
  position: number;
  name: string;
  type: string; // ya renderizado: "character varying(50)", "numeric(20,8)"
  udt_name: string; // "varchar", "_text", "weather_type_enum"
  type_kind:
    | "base"
    | "enum"
    | "composite"
    | "domain"
    | "range"
    | "multirange"
    | "pseudo"
    | "unknown";
  is_array: boolean;
  element_type: string | null;
  enum_values: string[] | null;
  nullable: boolean;
  default_expr: string | null;
  is_identity: boolean;
  is_generated: boolean;
  comment: string | null;
}

/**
 * FK saliente. `columns` y `ref_columns` se emparejan por índice: hoy todas
 * las FK de la base son de una sola columna, pero el backend soporta
 * compuestas y no hay que asumir longitud 1.
 */
export interface SchemaForeignKey {
  name: string;
  columns: string[];
  ref_schema: string;
  ref_table: string;
  ref_columns: string[];
  on_update: string; // "NO ACTION" | "CASCADE" | "SET NULL" | "RESTRICT" | "SET DEFAULT"
  on_delete: string;
}

/** FK entrante: `table`.`columns` apunta a `ref_columns` de la tabla actual. */
export interface SchemaReference {
  name: string;
  schema: string;
  table: string;
  columns: string[];
  ref_columns: string[];
  on_update: string;
  on_delete: string;
}

export interface SchemaConstraint {
  name: string;
  kind: "unique" | "check";
  columns: string[] | null; // null en varios CHECK
  definition: string;
}

export interface SchemaIndex {
  name: string;
  is_unique: boolean;
  is_primary: boolean;
  definition: string;
}

export interface SchemaTableDetail {
  schema: string;
  table: string;
  kind: SchemaTableKind;
  rows_estimate: number | null;
  comment: string | null;
  columns: SchemaColumn[];
  primary_key: string[]; // [] cuando la tabla no tiene PK
  foreign_keys: SchemaForeignKey[];
  referenced_by: SchemaReference[];
  constraints: SchemaConstraint[];
  indexes: SchemaIndex[];
}

/** Arista del grafo completo: from_table.from_columns -> to_table.to_columns. */
export interface SchemaEdge {
  name: string;
  from_table: string;
  from_columns: string[];
  to_table: string;
  to_columns: string[];
  on_update: string;
  on_delete: string;
}

export interface SchemaGraph {
  schema: string;
  nodes: string[]; // nombres de tabla, ya ordenados
  edges: SchemaEdge[];
  total_edges: number;
}
