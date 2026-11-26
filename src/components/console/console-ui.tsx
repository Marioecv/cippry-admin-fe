"use client";

import * as React from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { AdminStatus, OutboxStatus } from "@/lib/types";

// ---------------------------------------------------------------------------
// Status rendering
// ---------------------------------------------------------------------------
export const ADMIN_STATUS_LABEL: Record<AdminStatus, string> = {
  approved: "Aprobada",
  under_review: "En revisión",
  hidden: "Oculta",
};

const ADMIN_STATUS_CLASS: Record<AdminStatus, string> = {
  approved:
    "border-transparent bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  under_review:
    "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  hidden:
    "border-transparent bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200",
};

export function AdminStatusBadge({ status }: { status: AdminStatus }) {
  const label = ADMIN_STATUS_LABEL[status] ?? status;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
        ADMIN_STATUS_CLASS[status] ?? "bg-muted text-muted-foreground"
      )}
    >
      {label}
    </span>
  );
}

/** In-flight Elasticsearch reindex indicator. */
export function OutboxBadge({ status }: { status: OutboxStatus }) {
  if (!status) return null;
  if (status === "failed") {
    return (
      <Badge variant="destructive" title="La reindexación falló">
        sincronización fallida
      </Badge>
    );
  }
  return (
    <Badge variant="muted" title="Reindexación en curso (asíncrona)">
      <RefreshCw className="mr-1 h-3 w-3 animate-spin" />
      sincronizando
    </Badge>
  );
}

export function BoolCell({ value }: { value: boolean | null | undefined }) {
  if (value == null) return <Minus className="h-4 w-4 text-muted-foreground" />;
  return value ? (
    <Check className="h-4 w-4 text-emerald-600" />
  ) : (
    <Minus className="h-4 w-4 text-muted-foreground" />
  );
}

export function DateText({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  const d = new Date(value);
  return (
    <span className="text-sm text-muted-foreground" title={value}>
      {Number.isNaN(d.getTime()) ? value : d.toLocaleString()}
    </span>
  );
}

export function Money({
  amount,
  currency,
}: {
  amount: number | null | undefined;
  currency?: string | null;
}) {
  if (amount == null) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="whitespace-nowrap font-medium">
      {amount.toLocaleString("es-CL")} {currency ?? ""}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Errors / guards
// ---------------------------------------------------------------------------
/** Renders the backend message verbatim (the API already speaks Spanish). */
export function ErrorPanel({ error }: { error: unknown }) {
  const forbidden = error instanceof ApiError && error.kind === "forbidden";
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border bg-card py-10 text-center text-sm">
      {forbidden ? (
        <>
          <ShieldAlert className="h-6 w-6 text-destructive" />
          <p className="font-medium">Se requieren privilegios de superuser.</p>
        </>
      ) : (
        <>
          <AlertTriangle className="h-6 w-6 text-destructive" />
          <p className="max-w-md font-medium">
            {error instanceof Error
              ? error.message
              : "No se pudieron cargar los datos."}
          </p>
          {error instanceof ApiError && error.status === 500 && (
            <p className="max-w-md text-xs text-muted-foreground">
              Un 500 en los listados suele significar que falta aplicar la
              migración de columnas de moderación en el backend.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Section disabled because the signed-in admin is not a superuser. */
export function ForbiddenPanel({
  message = "Esta sección requiere privilegios de superuser.",
}: {
  message?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border bg-card py-10 text-center text-sm">
      <ShieldAlert className="h-6 w-6 text-destructive" />
      <p className="font-medium">{message}</p>
      <p className="max-w-sm text-xs text-muted-foreground">
        Pide a un superuser que eleve tu rol para revisar o moderar estos datos.
      </p>
    </div>
  );
}

export function SectionSpinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------
export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  isFetching,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  isFetching?: boolean;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground">
        {total === 0 ? "Sin resultados" : `${from}–${to} de ${total}`}
        {isFetching && " · actualizando…"}
      </p>
      <div className="flex items-center gap-2">
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          aria-label="Filas por página"
        >
          {[25, 50, 100].map((s) => (
            <option key={s} value={s}>
              {s} / pág.
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Página anterior"
        >
          <ChevronLeft />
        </Button>
        <span className="text-xs text-muted-foreground">
          {page} / {lastPage}
        </span>
        <Button
          variant="outline"
          size="icon"
          disabled={page >= lastPage}
          onClick={() => onPageChange(page + 1)}
          aria-label="Página siguiente"
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Confirmation dialog (used before destructive/sensitive actions)
// ---------------------------------------------------------------------------
export function ConfirmDialog({
  title,
  description,
  confirmLabel = "Confirmar",
  destructive,
  pending,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Misc layout helpers
// ---------------------------------------------------------------------------
export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-md border p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        aria-label={label}
      />
    </div>
  );
}

export function DataRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-0.5 border-b py-2 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-3">
      <span className="w-48 shrink-0 text-xs font-medium text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 break-words text-sm">{children}</span>
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function InlineNotice({
  children,
  tone = "info",
}: {
  children: React.ReactNode;
  tone?: "info" | "warning";
}) {
  return (
    <p
      className={cn(
        "rounded-md border px-3 py-2 text-xs",
        tone === "warning"
          ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          : "bg-muted text-muted-foreground"
      )}
    >
      {children}
    </p>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="text-xs font-medium text-destructive">{message}</p>;
}
