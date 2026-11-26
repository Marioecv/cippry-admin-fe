"use client";

import * as React from "react";
import { AlertTriangle, Loader2, Plus, Search, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  onNew,
  newLabel = "Nuevo",
  disabled,
}: {
  title: string;
  description?: string;
  onNew?: () => void;
  newLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {onNew && (
        <Button onClick={onNew} disabled={disabled}>
          <Plus />
          {newLabel}
        </Button>
      )}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Buscar…",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-8"
      />
    </div>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
      {children}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  );
}

export function StateRow({
  colSpan,
  isLoading,
  error,
  isEmpty,
}: {
  colSpan: number;
  isLoading: boolean;
  error: unknown;
  isEmpty: boolean;
}) {
  if (isLoading) {
    return (
      <tr>
        <td colSpan={colSpan} className="py-10 text-center">
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        </td>
      </tr>
    );
  }
  if (error) {
    const forbidden = error instanceof ApiError && error.kind === "forbidden";
    return (
      <tr>
        <td colSpan={colSpan} className="py-10 text-center">
          <div className="mx-auto flex max-w-sm flex-col items-center gap-2 text-sm">
            {forbidden ? (
              <>
                <ShieldAlert className="h-6 w-6 text-destructive" />
                <p className="font-medium">
                  Se requieren privilegios de superuser.
                </p>
              </>
            ) : (
              <>
                <AlertTriangle className="h-6 w-6 text-destructive" />
                <p className="font-medium">
                  {error instanceof Error
                    ? error.message
                    : "No se pudieron cargar los datos."}
                </p>
              </>
            )}
          </div>
        </td>
      </tr>
    );
  }
  if (isEmpty) {
    return (
      <tr>
        <td
          colSpan={colSpan}
          className="py-10 text-center text-sm text-muted-foreground"
        >
          No hay registros.
        </td>
      </tr>
    );
  }
  return null;
}

export function Coords({
  lat,
  lng,
}: {
  lat: number | null;
  lng: number | null;
}) {
  if (lat == null || lng == null) {
    return <span className="text-muted-foreground">—</span>;
  }
  return (
    <span className="font-mono text-xs">
      {lat.toFixed(4)}, {lng.toFixed(4)}
    </span>
  );
}

export function AliasList({ aliases }: { aliases: string[] }) {
  if (!aliases?.length) {
    return <span className="text-muted-foreground">—</span>;
  }
  const shown = aliases.slice(0, 3);
  const rest = aliases.length - shown.length;
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((a) => (
        <Badge key={a} variant="muted">
          {a}
        </Badge>
      ))}
      {rest > 0 && <Badge variant="outline">+{rest}</Badge>}
    </div>
  );
}

export function MonoId({ id }: { id: string }) {
  return (
    <span className="font-mono text-xs text-muted-foreground" title={id}>
      {id.length > 10 ? `${id.slice(0, 8)}…` : id}
    </span>
  );
}
