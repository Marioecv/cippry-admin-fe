"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function CuisineTypesPage() {
  return (
    <NamedTypeCatalogPage
      resource="cuisine-types"
      title="Tipos de cocina"
      singular="tipo de cocina"
      usageNoun={{ one: "restaurante", many: "restaurantes" }}
      description="Catálogo multi-idioma de tipos de cocina; restaurants.cuisine_type guarda sus codes."
    />
  );
}
