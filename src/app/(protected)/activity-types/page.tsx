"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function ActivityTypesPage() {
  return (
    <NamedTypeCatalogPage
      resource="activity-types"
      title="Tipos de actividad"
      singular="tipo de actividad"
      usageNoun={{ one: "actividad", many: "actividades" }}
      description="Catálogo multi-idioma de tipos de actividad; activities.activity_type guarda sus codes."
    />
  );
}
