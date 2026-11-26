"use client";

// `listing_kind` de propiedades alimentado por el catálogo
// /admin/property-listing-kinds (badge + opciones de selects).

import {
  COLOR_RE,
  INACTIVE_SUFFIX,
  NamedTypeIcon,
  namedTypeLabel,
  namedTypeOption,
} from "@/components/console/named-type-ui";
import { useNamedTypeOptions } from "@/lib/hooks";
import {
  DEFAULT_LISTING_KIND,
  type NamedTypeResource,
} from "@/lib/types";

export { INACTIVE_SUFFIX };

/** Alias legacy: convierte cualquier fila de catálogo multi-idioma. */
export const listingKindOption = namedTypeOption;

/** Badge de un code de catálogo multi-idioma (kinds/tiers): display_name
 *  traducido, borde teñido con el color e icono del catálogo; deshabilitado
 *  lleva el sufijo "(inactivo)". Fallback sin catálogo: el code crudo. */
export function CatalogBadge({
  resource,
  code,
}: {
  resource: NamedTypeResource;
  code: string;
}) {
  const catalog = useNamedTypeOptions(resource);
  const item = catalog.data?.find((k) => k.code === code);
  const tint = item?.color && COLOR_RE.test(item.color) ? item.color : undefined;
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
      style={tint ? { borderColor: tint } : undefined}
      title={item ? `${code}${item.enabled ? "" : INACTIVE_SUFFIX}` : code}
    >
      {(item?.icon || tint) && (
        <NamedTypeIcon icon={item?.icon} color={tint} className="h-3 w-3" />
      )}
      {item ? namedTypeLabel(item) : code}
      {item && !item.enabled && <span className="opacity-70">{INACTIVE_SUFFIX}</span>}
    </span>
  );
}

export function ListingKindBadge({
  kind,
}: {
  kind: string | null | undefined;
}) {
  // Rows cached before the column existed arrive undefined -> standard.
  return (
    <CatalogBadge
      resource="property-listing-kinds"
      code={kind ?? DEFAULT_LISTING_KIND}
    />
  );
}
