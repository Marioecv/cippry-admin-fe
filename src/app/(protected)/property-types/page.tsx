"use client";

import { NamedTypeCatalogPage } from "@/components/console/named-type-catalog";

export default function PropertyTypesPage() {
  return (
    <NamedTypeCatalogPage
      resource="property-types"
      title="Tipos de propiedad"
      singular="tipo de propiedad"
      usageNoun={{ one: "propiedad", many: "propiedades" }}
      description="Catálogo multi-idioma de tipos de propiedad; properties.type guarda sus codes."
      inlineTranslations
    />
  );
}
