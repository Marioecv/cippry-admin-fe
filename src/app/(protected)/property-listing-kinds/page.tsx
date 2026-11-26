"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function PropertyListingKindsPage() {
  return (
    <NamedTypeCatalogPage
      resource="property-listing-kinds"
      title="Listing kinds de propiedades"
      singular="listing kind"
      usageNoun={{ one: "propiedad", many: "propiedades" }}
      description="Clasificación interna multi-idioma de las propiedades; properties.listing_kind guarda sus codes."
      createTranslations="optional"
    />
  );
}
