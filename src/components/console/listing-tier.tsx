"use client";

// `listing_tier` de propiedades alimentado por el catálogo
// /admin/property-listing-tiers. A diferencia del kind es NULLABLE:
// null/undefined = sin tier y no se renderiza badge.

import { CatalogBadge } from "@/components/console/listing-kind";

export function ListingTierBadge({
  tier,
}: {
  tier: string | null | undefined;
}) {
  if (!tier) return null;
  return <CatalogBadge resource="property-listing-tiers" code={tier} />;
}
