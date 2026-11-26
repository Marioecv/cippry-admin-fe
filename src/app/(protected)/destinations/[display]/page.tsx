"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  RefreshCw,
  Route,
  Save,
  Trash2,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MonoId, StateRow } from "@/components/geo/section-ui";
import {
  AdminStatusBadge,
  DataRow,
  DateText,
  ErrorPanel,
  FieldError,
  ForbiddenPanel,
  Money,
  Panel,
  SectionSpinner,
} from "@/components/console/console-ui";
import {
  DestinationSyncBadge,
  FaIconPreview,
  StructureChips,
  normalizeFaColor,
} from "@/components/console/destination-ui";
import {
  DeleteDestinationDialog,
  EditorialFields,
  RenameDestinationDialog,
  type EditorialState,
} from "@/components/console/destination-dialogs";
import {
  ck,
  getDestination,
  listDestinationProperties,
  reindexDestination,
  renameDestination,
  updateDestination,
} from "@/lib/console";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { DestinationDetail, DestinationPatch } from "@/lib/types";

/**
 * The route segment arrives percent-encoded (the PK carries commas, spaces and
 * accents). A raw display never contains '%', so decoding is always safe.
 */
function decodeDisplay(segment: string | string[] | undefined): string {
  const raw = Array.isArray(segment) ? segment[0] : (segment ?? "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

type Tab = "data" | "properties";

export default function DestinationDetailPage() {
  const params = useParams<{ display: string }>();
  const display = decodeDisplay(params.display);
  const router = useRouter();
  const qc = useQueryClient();
  const { isReady, isSuperuser } = useAuth();

  const [tab, setTab] = useState<Tab>("data");
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const query = useQuery({
    queryKey: ck.destination(display),
    queryFn: () => getDestination(display),
    enabled: isSuperuser && Boolean(display),
  });

  const propsQuery = useQuery({
    queryKey: ck.destinationProperties(display),
    queryFn: () => listDestinationProperties(display),
    enabled: isSuperuser && Boolean(display),
  });

  const reindex = useMutation({
    mutationFn: () => reindexDestination(display),
    onSuccess: () => {
      toast.success("Reindexación encolada.");
      qc.invalidateQueries({ queryKey: ck.destination(display) });
      qc.invalidateQueries({ queryKey: ["destinations"] });
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo reindexar el destino."
      ),
  });

  // An empty rename body recalculates the display from the current IDs.
  const fixDisplay = useMutation({
    mutationFn: () => renameDestination(display, {}),
    onSuccess: (res) => {
      const count = res.properties_updated?.length ?? 0;
      toast.success(
        `Display corregido a “${res.destination.destination_display}”. ${count} propiedad(es) actualizada(s).`
      );
      qc.invalidateQueries({ queryKey: ["destinations"] });
      qc.invalidateQueries({ queryKey: ck.destination(display) });
      router.replace(
        `/destinations/${encodeURIComponent(res.destination.destination_display)}`
      );
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : "No se pudo corregir el display."
      ),
  });

  if (isReady && !isSuperuser) {
    return (
      <div>
        <BackRow />
        <ForbiddenPanel />
      </div>
    );
  }

  if (query.isLoading) {
    return (
      <div>
        <BackRow />
        <SectionSpinner />
      </div>
    );
  }

  if (query.error || !query.data) {
    return (
      <div>
        <BackRow />
        <ErrorPanel error={query.error} />
      </div>
    );
  }

  const d = query.data;
  const props = propsQuery.data ?? [];
  const stale =
    Boolean(d.canonical_display) &&
    d.canonical_display !== d.destination_display;

  return (
    <div className="space-y-4">
      <BackRow />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">
              {d.destination_display}
            </h1>
            <DestinationSyncBadge status={d.outbox_status} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StructureChips structure={d.destination_structure} />
            <span>·</span>
            <span>{d.properties_count} propiedad(es)</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => reindex.mutate()}
            disabled={reindex.isPending}
          >
            {reindex.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <RefreshCw />
            )}
            Reindexar
          </Button>
          <Button variant="outline" onClick={() => setRenaming(true)}>
            <Route />
            Renombrar
          </Button>
          <Button variant="destructive" onClick={() => setDeleting(true)}>
            <Trash2 />
            Eliminar
          </Button>
        </div>
      </div>

      {stale && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            El display no coincide con su jerarquía: debería ser{" "}
            <em className="font-medium">{d.canonical_display}</em>
          </span>
          <Button
            size="sm"
            onClick={() => fixDisplay.mutate()}
            disabled={fixDisplay.isPending}
          >
            {fixDisplay.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Wand2 />
            )}
            Corregir
          </Button>
        </div>
      )}

      {d.canonical_display_error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            No se pudo derivar el display: {d.canonical_display_error}
          </span>
          <Button size="sm" onClick={() => setRenaming(true)}>
            <Route />
            Completar jerarquía
          </Button>
        </div>
      )}

      <div className="flex gap-1 border-b">
        <TabButton active={tab === "data"} onClick={() => setTab("data")}>
          Datos
        </TabButton>
        <TabButton
          active={tab === "properties"}
          onClick={() => setTab("properties")}
        >
          Propiedades ({d.properties_count})
        </TabButton>
      </div>

      {tab === "data" ? (
        <div className="space-y-4">
          <Panel
            title="Jerarquía geográfica"
            description="Determina el display. Para cambiarla usa “Renombrar”."
            actions={
              <Button variant="outline" size="sm" onClick={() => setRenaming(true)}>
                <Route />
                Renombrar
              </Button>
            }
          >
            <DataRow label="País">
              <GeoValue id={d.country_id} name={d.country_name} />
            </DataRow>
            <DataRow label="Región (admin area 1)">
              <GeoValue id={d.admin_area_1_id} name={d.admin_area_1_name} />
            </DataRow>
            <DataRow label="Provincia (admin area 2)">
              {d.municipality_id ? (
                <span className="text-muted-foreground">
                  Ignorada: hay comuna asignada
                </span>
              ) : (
                <GeoValue id={d.admin_area_2_id} name={d.admin_area_2_name} />
              )}
            </DataRow>
            <DataRow label="Comuna (municipio)">
              <GeoValue id={d.municipality_id} name={d.municipality_name} />
            </DataRow>
            <DataRow label="Localidad (place)">
              <GeoValue id={d.place_id} name={d.place_name} />
            </DataRow>
            <DataRow label="Estructura">
              <StructureChips
                structure={d.destination_structure}
                labels={d.destination_structure_labels}
              />
            </DataRow>
            <DataRow label="Icono actual">
              <FaIconPreview
                icon={d.fa_icon}
                style={d.fa_style}
                color={d.fa_color}
              />
            </DataRow>
            <DataRow label="Creado">
              <DateText value={d.created_at} />
            </DataRow>
            <DataRow label="Actualizado">
              <DateText value={d.updated_at} />
            </DataRow>
          </Panel>

          <EditorialForm
            key={d.destination_display + String(d.updated_at)}
            destination={d}
          />
        </div>
      ) : (
        <Panel
          title={`Propiedades (${props.length})`}
          description="Máximo 200, sin paginación. Enlazan a la sección Propiedades."
        >
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Título</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Ubicación</TableHead>
                  <TableHead>Precio</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Creada</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <StateRow
                  colSpan={6}
                  isLoading={propsQuery.isLoading}
                  error={propsQuery.error}
                  isEmpty={props.length === 0}
                />
                {props.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="max-w-[18rem]">
                      <Link
                        href={`/properties/${p.id}`}
                        className="block truncate font-medium hover:underline"
                        title={p.title}
                      >
                        {p.title}
                      </Link>
                      <MonoId id={p.id} />
                    </TableCell>
                    <TableCell>{p.type ?? "—"}</TableCell>
                    <TableCell className="text-sm">
                      {[p.city_display, p.region_display, p.country_display]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      <Money amount={p.price} currency={p.currency_code} />
                    </TableCell>
                    <TableCell>
                      <AdminStatusBadge status={p.admin_status} />
                    </TableCell>
                    <TableCell>
                      <DateText value={p.created_at} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
      )}

      {renaming && (
        <RenameDestinationDialog
          destination={d}
          onClose={() => setRenaming(false)}
          onRenamed={(newDisplay) =>
            router.replace(`/destinations/${encodeURIComponent(newDisplay)}`)
          }
        />
      )}

      {deleting && (
        <DeleteDestinationDialog
          display={d.destination_display}
          onClose={() => setDeleting(false)}
          onDeleted={() => router.replace("/destinations")}
          onViewProperties={() => setTab("properties")}
        />
      )}
    </div>
  );
}

function GeoValue({
  id,
  name,
}: {
  id: number | null;
  name: string | null;
}) {
  if (id == null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      {name ?? "(sin nombre)"}
      <Badge variant="outline" className="font-mono">
        {id}
      </Badge>
    </span>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
        active
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

/** PATCH accepts only the editorial fields, and only the touched ones. */
function EditorialForm({ destination }: { destination: DestinationDetail }) {
  const qc = useQueryClient();
  const initial: EditorialState = {
    destination_for: destination.destination_for ?? "",
    fa_icon: destination.fa_icon ?? "",
    fa_style: destination.fa_style ?? "",
    fa_color: destination.fa_color ?? "",
  };
  const [value, setValue] = useState<EditorialState>(initial);
  const [localError, setLocalError] = useState<string | null>(null);

  const buildPatch = (): DestinationPatch => {
    const patch: DestinationPatch = {};
    const next = {
      destination_for: value.destination_for.trim(),
      fa_icon: value.fa_icon.trim(),
      fa_style: value.fa_style,
      fa_color: normalizeFaColor(value.fa_color),
    };
    for (const key of Object.keys(next) as (keyof typeof next)[]) {
      const original = (initial[key] ?? "").trim();
      if (next[key] !== original) patch[key] = next[key];
    }
    return patch;
  };

  const mutation = useMutation({
    mutationFn: () => {
      const patch = buildPatch();
      if (Object.keys(patch).length === 0) {
        throw new Error("No hay cambios para guardar.");
      }
      return updateDestination(destination.destination_display, patch);
    },
    onSuccess: () => {
      toast.success("Destino actualizado.");
      qc.invalidateQueries({
        queryKey: ck.destination(destination.destination_display),
      });
      qc.invalidateQueries({ queryKey: ["destinations"] });
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo guardar el destino."
      ),
  });

  const dirty = Object.keys(buildPatch()).length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setLocalError(null);
        mutation.mutate();
      }}
    >
      <Panel
        title="Parte editorial"
        description="Lo único de texto libre. Solo se envían los campos modificados."
        actions={
          <Button type="submit" size="sm" disabled={!dirty || mutation.isPending}>
            {mutation.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Save />
            )}
            Guardar
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <EditorialFields
            value={value}
            onChange={setValue}
            idPrefix="edit-dest"
          />
          <div className="sm:col-span-2">
            <FieldError message={localError} />
          </div>
        </div>
      </Panel>
    </form>
  );
}

function BackRow() {
  return (
    <div className="mb-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/destinations">
          <ArrowLeft />
          Volver a Destinos
        </Link>
      </Button>
    </div>
  );
}
