"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Field, PageHeader, StateRow } from "@/components/geo/section-ui";
import {
  ConfirmDialog,
  DataRow,
  DateText,
  ErrorPanel,
  FieldError,
  ForbiddenPanel,
  InlineNotice,
  Panel,
  SectionSpinner,
} from "@/components/console/console-ui";
import { ApiError } from "@/lib/api";
import {
  emk,
  getEmbeddingMigrationStatus,
  listJobSchedule,
  setEmbeddingModel,
  updateJobSchedule,
} from "@/lib/embeddings";
import { useAuth } from "@/lib/auth";
import type {
  EmbeddingModelConflict,
  JobScheduleItem,
  JobSchedulePatch,
} from "@/lib/types";
import { cn } from "@/lib/utils";

// Poll while a migration is in flight; idle state needs no polling.
const POLL_MS = 20_000;
// Known OpenAI embedding models offered as quick picks (field is free-text).
const KNOWN_MODELS = ["text-embedding-3-small", "text-embedding-3-large"];
// Cloud Scheduler ticks every 5 min fixed: the API rejects lower values (400).
const MIN_INTERVAL_MINUTES = 5;
const MIGRATION_JOB = "embedding_migration";

const PHASE_META: Record<string, string> = {
  idle: "idle — sin migración",
  B: "fase B — copiando vectores al campo legacy",
  C: "fase C — re-embed masivo con el modelo nuevo",
};

function PhaseBadge({ phase }: { phase: string }) {
  const label = PHASE_META[phase];
  if (!label) {
    return (
      <Badge
        variant="outline"
        className="font-mono"
        title="Combinación inesperada reportada por el backend"
      >
        {phase}
      </Badge>
    );
  }
  if (phase === "idle") return <Badge variant="muted">{label}</Badge>;
  return (
    <Badge
      variant="outline"
      className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
    >
      {label}
    </Badge>
  );
}

/** Red variant of InlineNotice for job errors / stuck-migration alerts. */
function ErrorNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
      {children}
    </p>
  );
}

export default function EmbeddingMigrationPage() {
  const { isReady, isSuperuser } = useAuth();
  const qc = useQueryClient();

  const statusQuery = useQuery({
    queryKey: emk.migration,
    queryFn: getEmbeddingMigrationStatus,
    enabled: isSuperuser,
    refetchInterval: (q) =>
      q.state.data && q.state.data.phase !== "idle" ? POLL_MS : false,
  });
  const scheduleQuery = useQuery({
    queryKey: emk.jobSchedule,
    queryFn: listJobSchedule,
    enabled: isSuperuser,
  });

  const status = statusQuery.data;
  const migrating = Boolean(status && status.phase !== "idle");
  const items = scheduleQuery.data?.items ?? [];
  const migrationJob = items.find((i) => i.job_name === MIGRATION_JOB);
  const jobPaused = Boolean(migrationJob && !migrationJob.enabled);

  const [modelInput, setModelInput] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  // Pending PUT confirmed via the 409 flow (model unverifiable against OpenAI).
  const [confirmReq, setConfirmReq] = useState<{
    model: string;
    detail: string;
  } | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const modelMut = useMutation({
    mutationFn: ({ model, confirm }: { model: string; confirm?: boolean }) =>
      setEmbeddingModel(model, confirm),
    onSuccess: (res) => {
      // The echo is the full status row plus extras: cache it and refetch.
      qc.setQueryData(emk.migration, res);
      void qc.invalidateQueries({ queryKey: emk.migration });
      setConfirmReq(null);
      setCancelOpen(false);
      setLocalError(null);
      if (res.unchanged) {
        toast.info(`"${res.new_model_required}" ya era el modelo requerido.`);
      } else {
        toast.success(
          `Modelo requerido actualizado a "${res.new_model_required}".`
        );
      }
      if (res.model_check === "unverified") {
        toast.warning(
          "El backend no pudo verificar el modelo contra OpenAI (aplicado con confirmación)."
        );
      }
      if (res.cache_invalidated === false) {
        toast.warning(
          "No se pudo invalidar la caché Redis: se requiere intervención manual."
        );
      }
      for (const w of res.warnings ?? []) toast.warning(w);
    },
    onError: (err, vars) => {
      if (err instanceof ApiError && err.status === 409) {
        const body = err.body as EmbeddingModelConflict | null;
        if (body?.requires_confirmation) {
          setCancelOpen(false);
          setConfirmReq({
            model: vars.model,
            detail: body.detail ?? body.error ?? err.message,
          });
          return;
        }
      }
      // 400 (modelo rechazado por OpenAI) / 404 / otros: mostrar y no reintentar.
      setLocalError(
        err instanceof Error ? err.message : "No se pudo actualizar el modelo."
      );
    },
  });

  const submitModel = () => {
    const model = modelInput.trim();
    if (!model) {
      setLocalError("Indica el nombre del modelo destino.");
      return;
    }
    setLocalError(null);
    modelMut.mutate({ model });
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Migración de embeddings"
          description="Estado del vector semántico, modelo requerido y compuertas del job de migración."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Migración de embeddings"
        description="Estado del vector semántico, modelo requerido y compuertas del job de migración."
      />

      <div className="mb-4 space-y-2">
        {migrating && (
          <InlineNotice>
            Migración en curso: la vista se actualiza cada {POLL_MS / 1000} s.
          </InlineNotice>
        )}
        {migrating && status && !status.job_running && (
          <ErrorNotice>
            La migración está en fase {status.phase} pero el job no está
            corriendo (lock vencido): está detenido o atascado.
          </ErrorNotice>
        )}
        {migrating && jobPaused && (
          <InlineNotice tone="warning">
            El job <code>{MIGRATION_JOB}</code> está pausado: la migración queda
            congelada hasta reanudarlo.
          </InlineNotice>
        )}
        {status?.last_error && (
          <ErrorNotice>Último error del job: {status.last_error}</ErrorNotice>
        )}
      </div>

      <div className="space-y-4">
        <Panel
          title="Estado de la migración"
          description={
            status
              ? `${status.key} · ${status.status_vector} · ${status.dims} dims`
              : undefined
          }
          actions={
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void statusQuery.refetch()}
              disabled={statusQuery.isFetching}
              aria-label="Actualizar estado"
              title="Actualizar estado"
            >
              <RefreshCw
                className={cn(
                  "h-4 w-4",
                  statusQuery.isFetching && "animate-spin"
                )}
              />
            </Button>
          }
        >
          {statusQuery.isLoading ? (
            <SectionSpinner />
          ) : statusQuery.error ? (
            <ErrorPanel error={statusQuery.error} />
          ) : status ? (
            <>
              <div className="mb-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Modelo activo (kNN hoy)
                  </p>
                  <p className="mt-1 break-all font-mono text-sm">
                    {status.active_model}
                  </p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Modelo requerido (destino pedido)
                  </p>
                  <p className="mt-1 break-all font-mono text-sm">
                    {status.new_model_required}
                  </p>
                </div>
              </div>
              <div>
                <DataRow label="Fase">
                  <PhaseBadge phase={status.phase} />
                </DataRow>
                <DataRow label="Job de migración">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {status.job_running ? (
                      <Badge variant="muted">
                        <RefreshCw className="mr-1 h-3 w-3 animate-spin" />
                        job corriendo
                      </Badge>
                    ) : (
                      <Badge variant="outline">job detenido</Badge>
                    )}
                    {status.locked_at && (
                      <span className="text-xs text-muted-foreground">
                        lock: <DateText value={status.locked_at} />
                      </span>
                    )}
                  </span>
                </DataRow>
                <DataRow label="Último error del job">
                  {status.last_error ? (
                    <span className="font-mono text-xs text-destructive">
                      {status.last_error}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </DataRow>
                <DataRow label="Actualizado">
                  <DateText value={status.updated_at} />
                </DataRow>
              </div>
            </>
          ) : null}
        </Panel>

        <Panel
          title="Modelo destino"
          description="Pide al backend el modelo de embeddings al que migrar. Para cancelar una migración pedida, vuelve a pedir el modelo activo."
        >
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Modelo" htmlFor="emb-model">
              <Input
                id="emb-model"
                list="emb-models"
                value={modelInput}
                onChange={(e) => {
                  setModelInput(e.target.value);
                  setLocalError(null);
                }}
                placeholder={
                  status?.active_model ?? "text-embedding-3-large"
                }
                className="w-72 font-mono text-sm"
                disabled={!status || modelMut.isPending}
              />
              <datalist id="emb-models">
                {KNOWN_MODELS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </Field>
            <Button
              onClick={submitModel}
              disabled={!status || modelMut.isPending}
            >
              {modelMut.isPending && <Loader2 className="animate-spin" />}
              Solicitar modelo
            </Button>
            {migrating && status && (
              <Button
                variant="outline"
                onClick={() => setCancelOpen(true)}
                disabled={modelMut.isPending}
              >
                Cancelar migración
              </Button>
            )}
          </div>
          <FieldError message={localError} />
          <p className="mt-2 text-xs text-muted-foreground">
            El backend valida el modelo contra OpenAI (debe soportar{" "}
            <code>dimensions={status?.dims ?? 1536}</code>). Si no puede
            verificarlo, pedirá confirmación antes de aplicar el cambio.
          </p>
        </Panel>

        <Panel
          title="Compuertas de jobs"
          description="Habilitación e intervalo de los jobs programados. El scheduler corre cada 5 minutos fijo."
        >
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job</TableHead>
                  <TableHead>Habilitado</TableHead>
                  <TableHead>Intervalo (min)</TableHead>
                  <TableHead>Última corrida</TableHead>
                  <TableHead>Actualizado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <StateRow
                  colSpan={5}
                  isLoading={scheduleQuery.isLoading}
                  error={scheduleQuery.error}
                  isEmpty={items.length === 0}
                />
                {items.map((item) => (
                  <JobRow
                    key={`${item.job_name}:${item.updated_at}`}
                    item={item}
                    migrationActive={migrating}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </Panel>
      </div>

      {confirmReq && (
        <ConfirmDialog
          title="Confirmar modelo"
          description={confirmReq.detail}
          confirmLabel="Continuar de todas formas"
          pending={modelMut.isPending}
          onConfirm={() =>
            modelMut.mutate({ model: confirmReq.model, confirm: true })
          }
          onClose={() => setConfirmReq(null)}
        >
          <FieldError message={localError} />
        </ConfirmDialog>
      )}

      {cancelOpen && status && (
        <ConfirmDialog
          title="Cancelar migración"
          description={
            <>
              Se enviará <code>{status.active_model}</code> como modelo
              requerido (el activo hoy), lo que revierte la solicitud de
              migración.
            </>
          }
          confirmLabel="Cancelar migración"
          destructive
          pending={modelMut.isPending}
          onConfirm={() => modelMut.mutate({ model: status.active_model })}
          onClose={() => setCancelOpen(false)}
        >
          <FieldError message={localError} />
        </ConfirmDialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// One row of the job-schedule table: enabled toggle + editable interval.
// ---------------------------------------------------------------------------
function JobRow({
  item,
  migrationActive,
}: {
  item: JobScheduleItem;
  migrationActive: boolean;
}) {
  const qc = useQueryClient();
  const [minutes, setMinutes] = useState(String(item.interval_minutes));
  const [localError, setLocalError] = useState<string | null>(null);
  // Reference instant for the "atrasado" badge (frozen at mount).
  const [now] = useState(() => Date.now());

  const parsed = minutes.trim() === "" ? NaN : Number(minutes);
  const minutesValid =
    Number.isInteger(parsed) && parsed >= MIN_INTERVAL_MINUTES;
  const dirty = minutesValid && parsed !== item.interval_minutes;

  const updateMut = useMutation({
    mutationFn: (patch: JobSchedulePatch) =>
      updateJobSchedule(item.job_name, patch),
    onSuccess: (row) => {
      qc.setQueryData<{ items: JobScheduleItem[] } | undefined>(
        emk.jobSchedule,
        (old) =>
          old
            ? {
                items: old.items.map((i) =>
                  i.job_name === row.job_name ? row : i
                ),
              }
            : old
      );
      toast.success(`"${row.job_name}" actualizado.`);
    },
    onError: (err, patch) => {
      const message =
        err instanceof Error ? err.message : "No se pudo actualizar el job.";
      // Interval errors go inline under the input; toggle errors to a toast.
      if ("interval_minutes" in patch) setLocalError(message);
      else toast.error(message);
    },
  });

  // enabled && last_run_at older than the interval -> the scheduler is behind.
  const lastRun = item.last_run_at ? new Date(item.last_run_at).getTime() : NaN;
  const late =
    item.enabled &&
    Number.isFinite(lastRun) &&
    now - lastRun > item.interval_minutes * 60_000;

  return (
    <TableRow>
      <TableCell>
        <Badge variant="secondary" className="font-mono">
          {item.job_name}
        </Badge>
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Switch
            checked={item.enabled}
            disabled={updateMut.isPending}
            onCheckedChange={(v) => {
              setLocalError(null);
              updateMut.mutate({ enabled: v });
            }}
            aria-label={`Habilitar ${item.job_name}`}
          />
          <span className="text-xs text-muted-foreground">
            {item.enabled ? "activo" : "pausado"}
          </span>
        </div>
        {!item.enabled &&
          migrationActive &&
          item.job_name === MIGRATION_JOB && (
            <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
              migración congelada
            </p>
          )}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={MIN_INTERVAL_MINUTES}
            step={1}
            value={minutes}
            onChange={(e) => {
              setMinutes(e.target.value);
              setLocalError(null);
            }}
            className="h-8 w-24"
            disabled={updateMut.isPending}
            aria-label={`Intervalo de ${item.job_name} en minutos`}
          />
          {dirty && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                updateMut.mutate({ interval_minutes: parsed })
              }
              disabled={updateMut.isPending}
            >
              {updateMut.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          )}
        </div>
        {!minutesValid && minutes.trim() !== "" && (
          <FieldError
            message={`Mínimo ${MIN_INTERVAL_MINUTES} min (el scheduler corre cada 5).`}
          />
        )}
        {minutesValid && <FieldError message={localError} />}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <DateText value={item.last_run_at} />
          {late && (
            <Badge
              variant="outline"
              className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
              title={`Sin correr por más de ${item.interval_minutes} min`}
            >
              atrasado
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell>
        <DateText value={item.updated_at} />
      </TableCell>
    </TableRow>
  );
}
