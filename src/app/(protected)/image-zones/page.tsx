"use client";

import { ImageZoneCatalogPage } from "@/components/console/image-zone-catalog";

export default function ImageZonesPage() {
  return (
    <ImageZoneCatalogPage
      resource="image-zones"
      title="Zonas de imagen"
      singular="zona de imagen"
      usageNoun={{ one: "imagen de propiedad", many: "imágenes de propiedades" }}
      description="Catálogo multi-idioma de zonas de imagen; las imágenes de propiedades referencian su id."
    />
  );
}
