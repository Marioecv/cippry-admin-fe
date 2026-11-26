"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, UserRoundPlus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MonoId } from "@/components/geo/section-ui";
import {
  DateText,
  ErrorPanel,
  ForbiddenPanel,
  Panel,
  SectionSpinner,
} from "@/components/console/console-ui";
import { HostProfileForm } from "@/components/console/host-profile-form";
import {
  ck,
  getHostProfile,
  getServiceUser,
  updateHostProfile,
} from "@/lib/console";
import { useAuth } from "@/lib/auth";

export default function HostProfileDetailPage() {
  const params = useParams<{ id: string }>();
  const userId = params.id;
  const { isReady, isSuperuser } = useAuth();
  // Cuando la fila no existe, el form queda detrás de un CTA "Crear".
  const [creating, setCreating] = useState(false);

  const profileQuery = useQuery({
    queryKey: ck.hostProfile(userId),
    queryFn: () => getHostProfile(userId),
    enabled: isSuperuser,
  });
  // name/email del header: la fila puede no existir (lazy), así que el
  // encabezado siempre sale del usuario, no del join del endpoint.
  const userQuery = useQuery({
    queryKey: ck.serviceUser(userId),
    queryFn: () => getServiceUser(userId),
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

  if (profileQuery.isLoading || userQuery.isLoading) {
    return (
      <div>
        <BackRow />
        <SectionSpinner />
      </div>
    );
  }

  // GET devuelve 404 si el usuario no existe; cualquier otro error igual.
  if (profileQuery.error || userQuery.error) {
    return (
      <div>
        <BackRow />
        <ErrorPanel error={profileQuery.error ?? userQuery.error} />
      </div>
    );
  }

  const profile = profileQuery.data?.host_profile ?? null;
  const user = userQuery.data;
  const showForm = profile !== null || creating;

  return (
    <div className="space-y-4">
      <BackRow />

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">
            {profile?.public_name || user?.name || "Perfil de host"}
          </h1>
          {profile?.host_category_name && (
            <Badge variant="secondary">{profile.host_category_name}</Badge>
          )}
          {profile?.is_experienced_host && (
            <Badge variant="muted">experimentado</Badge>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <MonoId id={userId} />
          {user?.email && (
            <>
              <span>·</span>
              <span>{user.email}</span>
            </>
          )}
          {profile?.updated_at && (
            <>
              <span>·</span>
              <span>
                actualizado <DateText value={profile.updated_at} />
              </span>
            </>
          )}
        </div>
      </div>

      {showForm ? (
        <HostProfileForm
          // Remount cuando cambia la fila: el estado del form se recalcula.
          key={profile ? `${profile.id}:${profile.updated_at}` : "empty"}
          userId={userId}
          profile={profile}
          onSave={(patch) => updateHostProfile(userId, patch)}
        />
      ) : (
        <Panel
          title="Sin perfil de host"
          description="host_profiles es lazy: la fila se crea con el primer guardado (upsert por user_id)."
        >
          <Button onClick={() => setCreating(true)}>
            <UserRoundPlus />
            Crear perfil de host
          </Button>
        </Panel>
      )}
    </div>
  );
}

function BackRow() {
  return (
    <div className="mb-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/host-profiles">
          <ArrowLeft />
          Volver a Anfitriones
        </Link>
      </Button>
    </div>
  );
}
