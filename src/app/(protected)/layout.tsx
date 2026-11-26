"use client";

import Link from "next/link";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  Building2,
  ChefHat,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Coins,
  Compass,
  ContactRound,
  CookingPot,
  Cpu,
  Database,
  Gem,
  Globe2,
  Home,
  Hotel,
  Images,
  KeyRound,
  Landmark,
  Languages,
  Layers,
  Loader2,
  LogOut,
  Map,
  MapPin,
  Menu,
  Mountain,
  Percent,
  ScrollText,
  ShieldCheck,
  Tags,
  Tent,
  UserRound,
  Users,
  UsersRound,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

type SearchLike = { get(name: string): string | null } | null;

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  superuserOnly?: boolean;
  // Entrada deshabilitada "por implementar" (muestra badge, no navega).
  soon?: boolean;
  // Matcher de estado activo; el default es pathname === href o prefijo.
  isActive?: (pathname: string, search: SearchLike) => boolean;
}

interface NavSection {
  label: string;
  items: NavItem[];
}

// Mantenedores agrupados por dominio. Las rutas FE difieren del path del API:
// /users?is_host=true y /users?capability=COHOST son presets del mismo
// mantenedor de usuarios, no páginas separadas.
const NAV: NavSection[] = [
  {
    label: "Geografía y búsqueda",
    items: [
      { href: "/countries", label: "Countries", icon: Globe2 },
      { href: "/admin-areas-1", label: "Admin Areas 1", icon: Map },
      { href: "/admin-areas-2", label: "Admin Areas 2", icon: Landmark },
      { href: "/municipalities", label: "Municipalities", icon: Building2 },
      { href: "/places", label: "Places", icon: MapPin },
      {
        href: "/geo-structures",
        label: "Estructuras geográficas",
        icon: Languages,
        superuserOnly: true,
      },
      {
        href: "/destinations",
        label: "Destinos",
        icon: Compass,
        superuserOnly: true,
      },
      {
        href: "/macro-location-rules",
        label: "Reglas de macro-ubicación",
        icon: Layers,
        superuserOnly: true,
      },
      {
        href: "/geo-prompt-texts",
        label: "Textos del prompt (Luz)",
        icon: ScrollText,
        superuserOnly: true,
      },
    ],
  },
  {
    label: "Inventario",
    items: [
      {
        href: "/properties",
        label: "Propiedades",
        icon: Home,
        superuserOnly: true,
      },
      { href: "/activities", label: "Actividades", icon: Tent, soon: true },
      {
        href: "/cocinas",
        label: "Cocinas y restaurantes",
        icon: ChefHat,
        soon: true,
      },
    ],
  },
  {
    label: "Usuarios",
    items: [
      {
        href: "/users",
        label: "Usuarios",
        icon: UserRound,
        superuserOnly: true,
        // En /users con presets activos gana la entrada del preset.
        isActive: (p, s) =>
          (p === "/users" && !s?.get("is_host") && !s?.get("capability")) ||
          p.startsWith("/users/"),
      },
      {
        href: "/host-profiles",
        label: "Anfitriones",
        icon: ContactRound,
        superuserOnly: true,
      },
      {
        href: "/users?capability=COHOST",
        label: "Coanfitriones",
        icon: UsersRound,
        superuserOnly: true,
        isActive: (p, s) =>
          p === "/users" && s?.get("capability") === "COHOST",
      },
      { href: "/admins", label: "Admins", icon: Users, superuserOnly: true },
    ],
  },
  {
    label: "Catálogos",
    items: [
      {
        href: "/capabilities",
        label: "User capabilities",
        icon: KeyRound,
        superuserOnly: true,
      },
      {
        href: "/host-categories",
        label: "Categorías de anfitrión",
        icon: BadgeCheck,
        superuserOnly: true,
      },
      {
        href: "/languages",
        label: "Idiomas",
        icon: Languages,
        superuserOnly: true,
      },
      {
        href: "/currencies",
        label: "Monedas",
        icon: Coins,
        superuserOnly: true,
      },
      {
        href: "/exchange-rates",
        label: "Tipos de cambio",
        icon: ArrowLeftRight,
        superuserOnly: true,
      },
      {
        href: "/property-types",
        label: "Tipos de propiedad",
        icon: Hotel,
        superuserOnly: true,
      },
      {
        href: "/cuisine-types",
        label: "Tipos de cocina",
        icon: CookingPot,
        superuserOnly: true,
      },
      {
        href: "/activity-types",
        label: "Tipos de actividad",
        icon: CircleDashed,
        superuserOnly: true,
      },
      {
        href: "/property-listing-kinds",
        label: "Listing kinds (propiedades)",
        icon: Tags,
        superuserOnly: true,
      },
      {
        href: "/restaurant-listing-kinds",
        label: "Listing kinds (restaurantes)",
        icon: Tags,
        superuserOnly: true,
      },
      {
        href: "/activity-listing-kinds",
        label: "Listing kinds (actividades)",
        icon: Tags,
        superuserOnly: true,
      },
      {
        href: "/property-listing-tiers",
        label: "Tiers (propiedades)",
        icon: Gem,
        superuserOnly: true,
      },
      {
        href: "/restaurant-listing-tiers",
        label: "Tiers (restaurantes)",
        icon: Gem,
        superuserOnly: true,
      },
      {
        href: "/activity-listing-tiers",
        label: "Tiers (actividades)",
        icon: Gem,
        superuserOnly: true,
      },
      {
        href: "/image-zones",
        label: "Zonas de imagen",
        icon: Images,
        superuserOnly: true,
      },
      {
        href: "/restaurant-image-zones",
        label: "Zonas de imagen (restaurantes)",
        icon: UtensilsCrossed,
        superuserOnly: true,
      },
      {
        href: "/activity-image-zones",
        label: "Zonas de imagen (actividades)",
        icon: Mountain,
        superuserOnly: true,
      },
      {
        href: "/tax-profiles",
        label: "Perfiles de impuestos",
        icon: Percent,
        superuserOnly: true,
      },
    ],
  },
  {
    label: "Sistema",
    items: [
      {
        href: "/embedding-migration",
        label: "Migración de embeddings",
        icon: Cpu,
        superuserOnly: true,
      },
      {
        href: "/schema",
        label: "Estructura de la base",
        icon: Database,
        superuserOnly: true,
      },
    ],
  },
];

const NAV_COLLAPSED_KEY = "cippry:nav-collapsed";

function SidebarNav({ isSuperuser }: { isSuperuser: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams();
  // Section label -> collapsed. Persisted so the sidebar survives reloads.
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(
        localStorage.getItem(NAV_COLLAPSED_KEY) ?? "{}"
      ) as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const toggleSection = (label: string) =>
    setCollapsed((c) => {
      const next = { ...c, [label]: !c[label] };
      try {
        localStorage.setItem(NAV_COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        // private mode / quota: collapse still works for this session.
      }
      return next;
    });

  return (
    <>
      {NAV.map((section) => {
        const items = section.items.filter(
          (i) => !i.superuserOnly || isSuperuser
        );
        if (!items.length) return null;
        const isCollapsed = Boolean(collapsed[section.label]);
        return (
          <div key={section.label} className="pt-2 first:pt-0">
            <button
              type="button"
              onClick={() => toggleSection(section.label)}
              aria-expanded={!isCollapsed}
              className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70 transition-colors hover:text-foreground"
            >
              {section.label}
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {!isCollapsed && (
              <div className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                if (item.soon) {
                  return (
                    <div
                      key={item.href}
                      title="Por implementar"
                      className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground/60"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 flex-1">{item.label}</span>
                      <Badge variant="muted">pronto</Badge>
                    </div>
                  );
                }
                const active = item.isActive
                  ? item.isActive(pathname, search)
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-secondary text-secondary-foreground"
                        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="min-w-0">{item.label}</span>
                  </Link>
                );
              })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

export default function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isReady, isAuthenticated, me, isSuperuser, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (isReady && !isAuthenticated) router.replace("/login");
  }, [isReady, isAuthenticated, router]);

  // Close the mobile sidebar on navigation: adjust state during render
  // instead of an effect (avoids a cascading render).
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setMobileOpen(false);
  }

  if (!isReady || !isAuthenticated) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold">CIPPRY AI</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-2">
        <Suspense fallback={null}>
          <SidebarNav isSuperuser={isSuperuser} />
        </Suspense>
      </nav>
      <div className="border-t p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{me?.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {me?.email}
            </p>
          </div>
          <Badge variant={isSuperuser ? "default" : "secondary"}>
            {me?.role}
          </Badge>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => void logout("manual")}
        >
          <LogOut />
          Cerrar sesión
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-1">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r bg-card md:block">
        {SidebarContent}
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-64 border-r bg-card">
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b bg-background px-4 py-3 md:hidden">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Abrir menú"
          >
            {mobileOpen ? <X /> : <Menu />}
          </Button>
          <span className="text-sm font-semibold">CIPPRY Admin</span>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
