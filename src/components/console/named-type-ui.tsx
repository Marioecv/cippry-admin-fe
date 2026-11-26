"use client";

// Piezas visuales compartidas por los catálogos multi-idioma (NamedType*):
// el mantenedor genérico, los selects que los consumen y los badges.

import { createElement } from "react";
import { CircleDashed, icons, type LucideIcon } from "lucide-react";

import type { FkOption } from "@/components/geo/fk-select";
import type { NamedType } from "@/lib/types";
import { cn } from "@/lib/utils";

// Metadata visual POR ÍTEM (no por idioma — fuera del editor de traducciones):
// `icon` = nombre de icono Lucide kebab-case; `color` = hex CSS CON '#'
// (#rgb, #rgba, #rrggbb, #rrggbbaa). Ojo: a diferencia del `fa_color` de
// destinations, acá el '#' es obligatorio.
export const ICON_RE = /^[a-z0-9-]{1,50}$/;
export const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

/** Idioma de la GUI del admin para elegir `display_name`. */
export const UI_LANG = "es";

/** kebab-case ("building-2") -> componente Lucide ("Building2"); null si el
 *  nombre no existe en el paquete. */
export function lucideIcon(name: string | null | undefined): LucideIcon | null {
  if (!name) return null;
  const pascal = name
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return (icons as Record<string, LucideIcon | undefined>)[pascal] ?? null;
}

/** Icono del ítem teñido con su `color`; `CircleDashed` neutro cuando falta
 *  el icono o el nombre no existe en Lucide (genérico del FE público). */
export function NamedTypeIcon({
  icon,
  color,
  className = "h-4 w-4",
}: {
  icon: string | null | undefined;
  color?: string | null;
  className?: string;
}) {
  const resolved = lucideIcon(icon);
  const tint = color && COLOR_RE.test(color) ? color : undefined;
  return (
    <span
      className="inline-flex"
      title={
        icon
          ? resolved
            ? icon
            : `${icon} (sin icono Lucide)`
          : "icono genérico"
      }
    >
      {createElement(resolved ?? CircleDashed, {
        className: cn(className, !tint && "text-muted-foreground"),
        style: tint ? { color: tint } : undefined,
        "aria-hidden": true,
      })}
    </span>
  );
}

/** `display_name` en el idioma de la GUI, con fallback a 'es', luego a la
 *  primera traducción disponible y por último al code. */
export function namedTypeLabel(
  t: Pick<NamedType, "code" | "translations">,
  lang: string = UI_LANG
) {
  const tr = t.translations ?? [];
  return (
    tr.find((x) => x.language === lang)?.display_name ??
    tr.find((x) => x.language === "es")?.display_name ??
    tr[0]?.display_name ??
    t.code
  );
}

export const INACTIVE_SUFFIX = " (inactivo)";

/** Opción de select con label traducido e icono/color del catálogo;
 *  los deshabilitados llevan el sufijo "(inactivo)". */
export function namedTypeOption(k: NamedType): FkOption {
  return {
    id: k.code,
    label: namedTypeLabel(k) + (k.enabled ? "" : INACTIVE_SUFFIX),
    icon:
      k.icon || k.color ? (
        <NamedTypeIcon icon={k.icon} color={k.color} />
      ) : undefined,
  };
}
