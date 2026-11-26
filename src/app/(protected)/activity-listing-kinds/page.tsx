"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function ActivityListingKindsPage() {
  return (
    <NamedTypeCatalogPage
      resource="activity-listing-kinds"
      title="Listing kinds de actividades"
      singular="listing kind"
      usageNoun={{ one: "actividad", many: "actividades" }}
      description="Clasificación interna multi-idioma de las actividades; activities.listing_kind guarda sus codes."
      createTranslations="optional"
    />
  );
}
