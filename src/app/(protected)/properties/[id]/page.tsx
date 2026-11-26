"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Gavel,
  ImageOff,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { MonoId } from "@/components/geo/section-ui";
import {
  AdminStatusBadge,
  BoolCell,
  ConfirmDialog,
  DataRow,
  DateText,
  ErrorPanel,
  ForbiddenPanel,
  InlineNotice,
  Money,
  OutboxBadge,
  Panel,
  SectionSpinner,
} from "@/components/console/console-ui";
import { ListingKindBadge } from "@/components/console/listing-kind";
import { ListingTierBadge } from "@/components/console/listing-tier";
import { ModerationDialog } from "@/components/console/moderation-dialog";
import { PropertyEditForm } from "@/components/console/property-form";
import { ck, getProperty, reindexProperty } from "@/lib/console";
import { useAuth } from "@/lib/auth";

export default function PropertyDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { isReady, isSuperuser } = useAuth();
  const qc = useQueryClient();

  const [moderating, setModerating] = useState(false);
  const [confirmReindex, setConfirmReindex] = useState(false);

  const query = useQuery({
    queryKey: ck.property(id),
    queryFn: () => getProperty(id),
    enabled: isSuperuser,
  });

  const reindex = useMutation({
    mutationFn: () => reindexProperty(id),
    onSuccess: (res) => {
      toast.success(
        `Resincronización encolada (${res.op}). El buscador se actualiza de forma asíncrona.`
      );
      qc.invalidateQueries({ queryKey: ck.property(id) });
      setConfirmReindex(false);
    },
    onError: (err) => {
      setConfirmReindex(false);
      toast.error(
        err instanceof Error ? err.message : "No se pudo resincronizar."
      );
    },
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

  const p = query.data;
  const outbox = p.stats?.outbox_status ?? null;

  return (
    <div className="space-y-4">
      <BackRow />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{p.title}</h1>
            <AdminStatusBadge status={p.admin_status} />
            <ListingKindBadge kind={p.listing_kind} />
            <ListingTierBadge tier={p.listing_tier} />
            <OutboxBadge status={outbox} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <MonoId id={p.id} />
            <span>·</span>
            <span>
              {p.city_display || p.city}, {p.region_display || p.region},{" "}
              {p.country_display || p.country}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setConfirmReindex(true)}
            disabled={reindex.isPending}
          >
            {reindex.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <RefreshCw />
            )}
            Forzar resincronización
          </Button>
          <Button onClick={() => setModerating(true)}>
            <Gavel />
            Moderar
          </Button>
        </div>
      </div>

      {p.admin_notes && (
        <InlineNotice tone="warning">
          Nota de moderación: {p.admin_notes}
          {p.reviewed_at && (
            <>
              {" "}
              · revisada el <DateText value={p.reviewed_at} />
            </>
          )}
        </InlineNotice>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Anfitrión">
          <DataRow label="Nombre">
            {p.user_id ? (
              <Link
                href={`/users/${p.user_id}`}
                className="font-medium hover:underline"
              >
                {p.host_name ?? "—"}
              </Link>
            ) : (
              (p.host_name ?? "—")
            )}
          </DataRow>
          <DataRow label="Email">{p.host_email ?? "—"}</DataRow>
          <DataRow label="Teléfono">{p.host_phone ?? "—"}</DataRow>
          <DataRow label="Cuenta activa">
            <BoolCell value={p.host_is_active} />
          </DataRow>
          {p.user_id && (
            <div className="pt-2">
              <MonoId id={p.user_id} />
            </div>
          )}
        </Panel>

        <Panel title="Estadísticas">
          <DataRow label="Reservas">
            {p.stats?.reservations_count ?? 0}
          </DataRow>
          <DataRow label="Reseñas (BD)">
            {p.stats?.reviews_count_db ?? 0}
          </DataRow>
          <DataRow label="Rating">
            {p.overall_rating != null ? p.overall_rating : "—"} (
            {p.reviews_count} reseñas)
          </DataRow>
          <DataRow label="Precio">
            <Money amount={p.price} currency={p.currency_code} />
          </DataRow>
          <DataRow label="Creada">
            <DateText value={p.created_at} />
          </DataRow>
          <DataRow label="Actualizada">
            <DateText value={p.updated_at} />
          </DataRow>
        </Panel>

        <Panel
          title={`Imágenes (${p.images?.length ?? 0})`}
          description="Solo lectura."
        >
          {p.images?.length ? (
            <div className="grid grid-cols-3 gap-2">
              {p.images.map((img) => (
                <a
                  key={img.id}
                  href={img.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group relative block overflow-hidden rounded-md border"
                  title={img.zone ?? `Imagen ${img.order ?? ""}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={img.zone ?? "Imagen de la propiedad"}
                    className="aspect-square w-full object-cover transition-transform group-hover:scale-105"
                  />
                  <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">
                    {img.zone ?? `#${img.order ?? "?"}`}
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <ImageOff className="h-4 w-4" />
              Sin imágenes.
            </div>
          )}
        </Panel>
      </div>

      <PropertyEditForm key={p.id + String(p.updated_at)} property={p} />

      {moderating && (
        <ModerationDialog
          propertyId={p.id}
          propertyTitle={p.title}
          currentStatus={p.admin_status}
          currentNotes={p.admin_notes}
          onClose={() => setModerating(false)}
        />
      )}

      {confirmReindex && (
        <ConfirmDialog
          title="Forzar resincronización"
          description="Encola una reindexación de esta propiedad en Elasticsearch. Útil cuando la sincronización quedó en estado fallido. El efecto es asíncrono (segundos)."
          confirmLabel="Resincronizar"
          pending={reindex.isPending}
          onConfirm={() => reindex.mutate()}
          onClose={() => setConfirmReindex(false)}
        />
      )}
    </div>
  );
}

function BackRow() {
  return (
    <div className="mb-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/properties">
          <ArrowLeft />
          Volver a Propiedades
        </Link>
      </Button>
    </div>
  );
}
