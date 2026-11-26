"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function RestaurantListingKindsPage() {
  return (
    <NamedTypeCatalogPage
      resource="restaurant-listing-kinds"
      title="Listing kinds de restaurantes"
      singular="listing kind"
      usageNoun={{ one: "restaurante", many: "restaurantes" }}
      description="Clasificación interna multi-idioma de los restaurantes; restaurants.listing_kind guarda sus codes."
      createTranslations="optional"
    />
  );
}
