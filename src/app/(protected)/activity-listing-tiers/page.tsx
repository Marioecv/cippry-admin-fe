"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function ActivityListingTiersPage() {
  return (
    <NamedTypeCatalogPage
      resource="activity-listing-tiers"
      title="Tiers de actividades"
      singular="tier"
      usageNoun={{ one: "actividad", many: "actividades" }}
      description="Tiers comerciales multi-idioma de las actividades; activities.listing_tier guarda sus codes (nullable)."
      createTranslations="optional"
    />
  );
}
