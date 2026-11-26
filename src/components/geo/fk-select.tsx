"use client";

import type { ReactNode } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface FkOption {
  id: string;
  label: string;
  // Optional leading adornment (e.g. a catalog icon) shown before the label.
  icon?: ReactNode;
}

const ALL = "__all__";

interface FkSelectProps {
  value: string; // "" means unset/all
  onChange: (id: string) => void;
  options: FkOption[];
  placeholder?: string;
  // When true, adds a "Todos" clear entry (for filters). Otherwise required.
  allowAll?: boolean;
  allLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  id?: string;
  // Optional server-side search box rendered inside the dropdown. The parent
  // owns the (already debounced) query state; keystrokes are stopped from
  // reaching the Select typeahead.
  searchValue?: string;
  onSearchChange?: (v: string) => void;
  searchPlaceholder?: string;
  // Label for the current value when it is not among `options` (e.g. an entity
  // filtered out by the search box or a prefetch outside the first page).
  valueLabel?: string;
}

export function FkSelect({
  value,
  onChange,
  options,
  placeholder = "Selecciona…",
  allowAll = false,
  allLabel = "Todos",
  disabled = false,
  loading = false,
  className,
  id,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Buscar…",
  valueLabel,
}: FkSelectProps) {
  const selectItem = (o: FkOption) => (
    <SelectItem key={o.id} value={o.id}>
      {o.icon ? (
        <span className="inline-flex items-center gap-2">
          {o.icon}
          {o.label}
        </span>
      ) : (
        o.label
      )}
    </SelectItem>
  );
  return (
    <Select
      value={value === "" ? undefined : value}
      onValueChange={(v) => onChange(v === ALL ? "" : v)}
      disabled={disabled}
    >
      <SelectTrigger id={id} className={cn("w-full", className)}>
        <SelectValue
          placeholder={loading ? "Cargando…" : placeholder}
        />
      </SelectTrigger>
      <SelectContent>
        {onSearchChange && (
          // Keydown must not reach the Select content: its typeahead would
          // steal focus on every keystroke.
          <div
            className="sticky top-0 z-10 bg-popover p-1"
            onKeyDown={(e) => e.stopPropagation()}
          >
            <Input
              value={searchValue ?? ""}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-8"
            />
          </div>
        )}
        {allowAll && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {value !== "" && !options.some((o) => o.id === value) && (
          <SelectItem value={value}>
            {valueLabel ? (
              valueLabel
            ) : (
              <span className="font-mono text-xs">
                ID: {value} (fuera del catálogo)
              </span>
            )}
          </SelectItem>
        )}
        {options.map(selectItem)}
        {options.length === 0 && !loading && (
          <div className="px-2 py-1.5 text-xs text-muted-foreground">
            Sin resultados
          </div>
        )}
      </SelectContent>
    </Select>
  );
}
