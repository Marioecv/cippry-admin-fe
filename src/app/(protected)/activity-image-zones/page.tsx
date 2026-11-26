"use client";

import { ImageZoneCatalogPage } from "@/components/console/image-zone-catalog";

export default function ActivityImageZonesPage() {
  return (
    <ImageZoneCatalogPage
      resource="activity-image-zones"
      title="Zonas de imagen de actividades"
      singular="zona de imagen de actividad"
      usageNoun={{ one: "imagen de actividad", many: "imágenes de actividades" }}
      description="Catálogo multi-idioma de zonas de imagen; las imágenes de actividades referencian su id."
    />
  );
}
