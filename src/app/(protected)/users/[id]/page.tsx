"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Field, MonoId, StateRow } from "@/components/geo/section-ui";
import {
  AdminStatusBadge,
  BoolCell,
  ConfirmDialog,
  DataRow,
  DateText,
  ErrorPanel,
  FieldError,
  ForbiddenPanel,
  InlineNotice,
  Money,
  Panel,
  SectionSpinner,
} from "@/components/console/console-ui";
import { UserEditForm } from "@/components/console/user-form";
import { HostProfileSection } from "@/components/console/host-profile-form";
import {
  ck,
  getServiceUser,
  listServiceUserProperties,
  updateServiceUserStatus,
} from "@/lib/console";
import { useAuth } from "@/lib/auth";
import type { ServiceUserDetail } from "@/lib/types";

export default function UserDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { isReady, isSuperuser } = useAuth();

  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reactivateOpen, setReactivateOpen] = useState(false);

  const query = useQuery({
    queryKey: ck.serviceUser(id),
    queryFn: () => getServiceUser(id),
    enabled: isSuperuser,
  });

  const propsQuery = useQuery({
    queryKey: ck.serviceUserProperties(id),
    queryFn: () => listServiceUserProperties(id),
    enabled: isSuperuser,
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

  const u = query.data;
  const props = propsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <BackRow />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">{u.name}</h1>
            <Badge variant="secondary">{u.user_type ?? "—"}</Badge>
            {u.is_host && <Badge variant="muted">host</Badge>}
            {u.is_active ? (
              <Badge variant="success">activo</Badge>
            ) : (
              <Badge variant="destructive">suspendido</Badge>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <MonoId id={u.id} />
            <span>·</span>
            <span>{u.email}</span>
          </div>
        </div>
        {u.is_active ? (
          <Button
            variant="destructive"
            onClick={() => setSuspendOpen(true)}
          >
            <UserX />
            Suspender cuenta
          </Button>
        ) : (
          <Button onClick={() => setReactivateOpen(true)}>
            <UserCheck />
            Reactivar cuenta
          </Button>
        )}
      </div>

      {!u.is_active && (
        <InlineNotice tone="warning">
          Suspendido el <DateText value={u.suspended_at} />
          {u.suspension_reason && <> · Motivo: {u.suspension_reason}</>}
        </InlineNotice>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel title="Cuenta">
          <DataRow label="Apellidos">{u.last_names ?? "—"}</DataRow>
          <DataRow label="Teléfono">{u.phone ?? "—"}</DataRow>
          <DataRow label="Nacimiento">{u.birthdate ?? "—"}</DataRow>
          <DataRow label="Ubicación">{u.location ?? "—"}</DataRow>
          <DataRow label="País">
            {u.geo?.country_name ?? (u.country_id != null ? `#${u.country_id}` : "—")}
          </DataRow>
          <DataRow label="Residencia">
            {u.geo
              ? [
                  u.geo.place_display,
                  u.geo.municipality_display,
                  u.geo.admin_area_2_display,
                  u.geo.admin_area_1_display,
                ]
                  .filter(Boolean)
                  .join(" · ") || "—"
              : "—"}
          </DataRow>
          <DataRow label="Idioma">{u.preferred_language ?? "—"}</DataRow>
          <DataRow label="Moneda">{u.preferred_currency ?? "—"}</DataRow>
          <DataRow label="Capabilities">
            {u.capabilities?.length ? (
              <span className="flex flex-wrap gap-1">
                {u.capabilities.map((c) => (
                  <Badge key={c} variant="muted">
                    {c}
                  </Badge>
                ))}
              </span>
            ) : (
              "—"
            )}
          </DataRow>
          <DataRow label="Categoría host">{u.host_category ?? "—"}</DataRow>
          <DataRow label="Último acceso">
            <DateText value={u.last_login} />
          </DataRow>
          <DataRow label="Creado">
            <DateText value={u.created_at} />
          </DataRow>
        </Panel>

        <Panel title="Verificaciones">
          <DataRow label="Email">
            <BoolCell value={u.verified_email} />
          </DataRow>
          <DataRow label="Teléfono">
            <BoolCell value={u.verified_phone} />
          </DataRow>
          <DataRow label="Identidad">
            <BoolCell value={u.gov_id_verified} />
          </DataRow>
          <DataRow label="Notificaciones email">
            <BoolCell value={u.email_notifications_enabled} />
          </DataRow>
          <DataRow label="Rating">
            {u.rating != null ? u.rating.toFixed(1) : "—"} (
            {u.number_of_reviews ?? 0} reseñas)
          </DataRow>
        </Panel>

        <Panel title="Estadísticas">
          <DataRow label="Propiedades">
            {u.stats?.properties_count ?? 0}
          </DataRow>
          <DataRow label="No aprobadas">
            {u.stats?.properties_not_approved ?? 0}
          </DataRow>
          <DataRow label="Reservas">
            {u.stats?.reservations_count ?? 0}
          </DataRow>
        </Panel>
      </div>

      <HostProfileSection userId={u.id} />

      <Panel
        title={`Propiedades (${props.length})`}
        description="Máximo 200, sin paginación. Enlazan a la sección Propiedades."
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Ubicación</TableHead>
                <TableHead>Precio</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Creada</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <StateRow
                colSpan={5}
                isLoading={propsQuery.isLoading}
                error={propsQuery.error}
                isEmpty={props.length === 0}
              />
              {props.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link
                      href={`/properties/${p.id}`}
                      className="font-medium hover:underline"
                    >
                      {p.title}
                    </Link>
                    <MonoId id={p.id} />
                  </TableCell>
                  <TableCell className="text-sm">
                    {[p.city, p.region].filter(Boolean).join(", ") || "—"}
                  </TableCell>
                  <TableCell>
                    <Money amount={p.price} />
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

      <UserEditForm key={u.id + String(u.updated_at)} user={u} />

      {suspendOpen && (
        <SuspendDialog user={u} onClose={() => setSuspendOpen(false)} />
      )}
      {reactivateOpen && (
        <ReactivateDialog user={u} onClose={() => setReactivateOpen(false)} />
      )}
    </div>
  );
}

function SuspendDialog({
  user,
  onClose,
}: {
  user: ServiceUserDetail;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      updateServiceUserStatus(user.id, {
        is_active: false,
        suspension_reason: reason.trim(),
      }),
    onSuccess: (updated) => {
      toast.success("Cuenta suspendida.");
      qc.setQueryData(["service-user", user.id], updated);
      qc.invalidateQueries({ queryKey: ["service-user", user.id] });
      qc.invalidateQueries({ queryKey: ["service-users"] });
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo suspender la cuenta."
      ),
  });

  const submit = () => {
    setLocalError(null);
    if (!reason.trim()) {
      setLocalError("El motivo de suspensión es obligatorio.");
      return;
    }
    mutation.mutate();
  };

  return (
    <ConfirmDialog
      title={`Suspender a ${user.name}`}
      description={
        <>
          El usuario no podrá iniciar sesión (email/password, Google, Facebook)
          ni renovar su sesión. <strong>Un token de acceso ya emitido sigue
          válido hasta 1 hora</strong>: la suspensión no lo expulsa de forma
          instantánea.
        </>
      }
      confirmLabel="Suspender"
      destructive
      pending={mutation.isPending}
      onConfirm={submit}
      onClose={onClose}
    >
      <Field label="Motivo de suspensión *" htmlFor="suspension_reason">
        <Textarea
          id="suspension_reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ej: Documentación de identidad fraudulenta"
        />
      </Field>
      <FieldError message={localError} />
    </ConfirmDialog>
  );
}

function ReactivateDialog({
  user,
  onClose,
}: {
  user: ServiceUserDetail;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      updateServiceUserStatus(user.id, { is_active: true }),
    onSuccess: (updated) => {
      toast.success("Cuenta reactivada.");
      qc.setQueryData(["service-user", user.id], updated);
      qc.invalidateQueries({ queryKey: ["service-user", user.id] });
      qc.invalidateQueries({ queryKey: ["service-users"] });
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo reactivar la cuenta."
      ),
  });

  return (
    <ConfirmDialog
      title={`Reactivar a ${user.name}`}
      description="El usuario podrá volver a iniciar sesión. Se limpiarán la fecha y el motivo de suspensión."
      confirmLabel="Reactivar"
      pending={mutation.isPending}
      onConfirm={() => mutation.mutate()}
      onClose={onClose}
    >
      <FieldError message={localError} />
    </ConfirmDialog>
  );
}

function BackRow() {
  return (
    <div className="mb-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/users">
          <ArrowLeft />
          Volver a Usuarios
        </Link>
      </Button>
    </div>
  );
}
