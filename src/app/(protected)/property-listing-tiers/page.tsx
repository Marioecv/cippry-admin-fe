"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function PropertyListingTiersPage() {
  return (
    <NamedTypeCatalogPage
      resource="property-listing-tiers"
      title="Tiers de propiedades"
      singular="tier"
      usageNoun={{ one: "propiedad", many: "propiedades" }}
      description="Tiers comerciales multi-idioma de las propiedades; properties.listing_tier guarda sus codes (nullable)."
      createTranslations="optional"
    />
  );
}
