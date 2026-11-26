"use client";

import { ImageZoneCatalogPage } from "@/components/console/image-zone-catalog";

export default function RestaurantImageZonesPage() {
  return (
    <ImageZoneCatalogPage
      resource="restaurant-image-zones"
      title="Zonas de imagen de restaurantes"
      singular="zona de imagen de restaurante"
      usageNoun={{
        one: "imagen de restaurante",
        many: "imágenes de restaurantes",
      }}
      description="Catálogo multi-idioma de zonas de imagen; las imágenes de restaurantes referencian su id."
    />
  );
}
