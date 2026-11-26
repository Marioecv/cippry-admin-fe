"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function RestaurantListingTiersPage() {
  return (
    <NamedTypeCatalogPage
      resource="restaurant-listing-tiers"
      title="Tiers de restaurantes"
      singular="tier"
      usageNoun={{ one: "restaurante", many: "restaurantes" }}
      description="Tiers comerciales multi-idioma de los restaurantes; restaurants.listing_tier guarda sus codes (nullable)."
      createTranslations="optional"
    />
  );
}
