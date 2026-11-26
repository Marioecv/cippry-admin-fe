// Data-access layer for the moderation console (properties + service users).
// Every endpoint requires a superuser Bearer token (enforced by the backend).

import { apiFetch } from "./api";
import type {
  Destination,
  DestinationCreateBody,
  DestinationDetail,
  DestinationPatch,
  DestinationProperty,
  DestinationRenameBody,
  DestinationRenameResponse,
  HostProfile,
  HostProfileListItem,
  HostProfilePatch,
  HostProfileResponse,
  ModerationPatch,
  Paginated,
  PropertyDetail,
  PropertyListItem,
  PropertyPatch,
  ReindexResponse,
  ServiceUserDetail,
  ServiceUserListItem,
  ServiceUserPatch,
  UserPropertySummary,
  UserStatusPatch,
} from "./types";

export interface PropertyFilters {
  q?: string;
  admin_status?: string;
  user_id?: string;
  type?: string;
  country_id?: string;
  admin_area_1_id?: string;
  admin_area_2_id?: string;
  municipality_id?: string;
  place_id?: string;
  // Exact match against properties.macro_locations (TEXT[]); options come
  // from geo_macro_location_rules via /admin/geo/macro-location-rules/macros.
  macro_location?: string;
  // Code of /admin/property-listing-kinds (disabled codes included).
  listing_kind?: string;
  // Code of /admin/property-listing-tiers (disabled codes included); a
  // nonexistent code simply yields an empty list.
  listing_tier?: string;
  missing_geo?: boolean;
  without_images?: boolean;
  sort_by?: string;
  order?: string;
  page?: number;
  page_size?: number;
}

export interface UserFilters {
  q?: string;
  user_type?: string;
  is_host?: string;
  // Exact match contra users.capabilities (TEXT[] de codes); el server lo
  // uppercasa. Alimenta el preset /users?capability=COHOST del nav.
  capability?: string;
  is_active?: string;
  verified_email?: string;
  verified_phone?: string;
  gov_id_verified?: string;
  sort_by?: string;
  order?: string;
  page?: number;
  page_size?: number;
}

export interface HostProfileFilters {
  q?: string;
  host_category?: string;
  is_experienced_host?: string; // "true" | "false"
  sort_by?: string;
  order?: string;
  page?: number;
  page_size?: number;
}

export interface DestinationFilters {
  q?: string;
  country_id?: string;
  admin_area_1_id?: string;
  admin_area_2_id?: string;
  municipality_id?: string;
  place_id?: string;
  // Exact match on the positional bitmask (e.g. "1,1,0,1,1").
  destination_structure?: string;
  missing_geo?: boolean;
  orphans?: boolean;
  sort_by?: string;
  order?: string;
  page?: number;
  page_size?: number;
}

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------
export const ck = {
  properties: (f: PropertyFilters) => ["properties", { ...f }] as const,
  property: (id: string) => ["property", id] as const,
  serviceUsers: (f: UserFilters) => ["service-users", { ...f }] as const,
  serviceUser: (id: string) => ["service-user", id] as const,
  serviceUserProperties: (id: string) =>
    ["service-user-properties", id] as const,
  serviceUserHostProfile: (id: string) =>
    ["service-user-host-profile", id] as const,
  hostProfiles: (f: HostProfileFilters) =>
    ["host-profiles", { ...f }] as const,
  hostProfile: (userId: string) => ["host-profile", userId] as const,
  destinations: (f: DestinationFilters) => ["destinations", { ...f }] as const,
  destination: (display: string) => ["destination", display] as const,
  destinationProperties: (display: string) =>
    ["destination-properties", display] as const,
};

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------
export function listProperties(f: PropertyFilters) {
  return apiFetch<Paginated<PropertyListItem>>("/admin/properties", {
    query: {
      ...f,
      // Booleans are only sent when active (omitted = no filter).
      missing_geo: f.missing_geo ? "true" : undefined,
      without_images: f.without_images ? "true" : undefined,
    },
  });
}

export function getProperty(id: string) {
  return apiFetch<PropertyDetail>(`/admin/properties/${id}`);
}

export function updateProperty(id: string, body: PropertyPatch) {
  return apiFetch<PropertyDetail>(`/admin/properties/${id}`, {
    method: "PATCH",
    body,
  });
}

export function moderateProperty(id: string, body: ModerationPatch) {
  return apiFetch<PropertyDetail>(`/admin/properties/${id}/moderation`, {
    method: "PATCH",
    body,
  });
}

export function reindexProperty(id: string) {
  return apiFetch<ReindexResponse>(`/admin/properties/${id}/reindex`, {
    method: "POST",
  });
}

// ---------------------------------------------------------------------------
// Service users (guests / hosts). NOT the back-office admins (see /admin/admins).
// ---------------------------------------------------------------------------
export function listServiceUsers(f: UserFilters) {
  return apiFetch<Paginated<ServiceUserListItem>>("/admin/users", {
    query: { ...f },
  });
}

export function getServiceUser(id: string) {
  return apiFetch<ServiceUserDetail>(`/admin/users/${id}`);
}

export async function listServiceUserProperties(id: string) {
  // Documented as a bare list (max 200, unpaginated); tolerate the `items`
  // envelope too so the UI never breaks if the backend normalizes it.
  const data = await apiFetch<
    UserPropertySummary[] | { items: UserPropertySummary[] }
  >(`/admin/users/${id}/properties`);
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export function updateServiceUser(id: string, body: ServiceUserPatch) {
  return apiFetch<ServiceUserDetail>(`/admin/users/${id}`, {
    method: "PATCH",
    body,
  });
}

export function updateServiceUserStatus(id: string, body: UserStatusPatch) {
  return apiFetch<ServiceUserDetail>(`/admin/users/${id}/status`, {
    method: "PATCH",
    body,
  });
}

// host_profiles es 1:1 LAZY: la fila se crea recién cuando el usuario edita su
// perfil de host o un admin hace este PATCH (upsert). GET responde
// {"host_profile": null} si no hay fila.
export function getServiceUserHostProfile(id: string) {
  return apiFetch<HostProfileResponse>(`/admin/users/${id}/host-profile`);
}

export function updateServiceUserHostProfile(
  id: string,
  body: HostProfilePatch
) {
  return apiFetch<HostProfileResponse>(`/admin/users/${id}/host-profile`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Host profiles maintainer (/admin/host-profiles): same table as the per-user
// endpoint above — the list joins users (name/email read-only), GET wraps the
// row as {"host_profile": ...|null} and PATCH is the upsert (returns the bare
// row without joins).
// ---------------------------------------------------------------------------
export function listHostProfiles(f: HostProfileFilters) {
  return apiFetch<Paginated<HostProfileListItem>>("/admin/host-profiles", {
    query: { ...f },
  });
}

export function getHostProfile(userId: string) {
  return apiFetch<HostProfileResponse>(`/admin/host-profiles/${userId}`);
}

export function updateHostProfile(userId: string, body: HostProfilePatch) {
  return apiFetch<HostProfile>(`/admin/host-profiles/${userId}`, {
    method: "PATCH",
    body,
  });
}

// ---------------------------------------------------------------------------
// Destinations (derived search data; PK is the display text itself).
// The display contains commas, spaces and accents — it MUST be percent-encoded
// when placed in the URL path, never concatenated raw.
// ---------------------------------------------------------------------------
const destPath = (display: string) =>
  `/admin/destinations/${encodeURIComponent(display)}`;

export function listDestinations(f: DestinationFilters) {
  return apiFetch<Paginated<Destination>>("/admin/destinations", {
    query: {
      ...f,
      // Booleans are only sent when active (omitted = no filter).
      missing_geo: f.missing_geo ? "true" : undefined,
      orphans: f.orphans ? "true" : undefined,
    },
  });
}

export function getDestination(display: string) {
  return apiFetch<DestinationDetail>(destPath(display));
}

export async function listDestinationProperties(display: string) {
  // Documented as a bare list (max 200, unpaginated); tolerate the `items`
  // envelope too so the UI never breaks if the backend normalizes it.
  const data = await apiFetch<
    DestinationProperty[] | { items: DestinationProperty[] }
  >(`${destPath(display)}/properties`);
  return Array.isArray(data) ? data : (data?.items ?? []);
}

export function createDestination(body: DestinationCreateBody) {
  return apiFetch<Destination>("/admin/destinations", {
    method: "POST",
    body,
  });
}

export function updateDestination(display: string, body: DestinationPatch) {
  return apiFetch<Destination>(destPath(display), {
    method: "PATCH",
    body,
  });
}

export function renameDestination(display: string, body: DestinationRenameBody) {
  return apiFetch<DestinationRenameResponse>(`${destPath(display)}/rename`, {
    method: "POST",
    body,
  });
}

export function deleteDestination(display: string, force = false) {
  return apiFetch<{ destination_display: string; deleted: boolean }>(
    destPath(display),
    { method: "DELETE", query: { force: force ? "true" : undefined } }
  );
}

export function reindexDestination(display: string) {
  return apiFetch<{ destination_display: string; op: "upsert" | "delete" }>(
    `${destPath(display)}/reindex`,
    { method: "POST" }
  );
}
