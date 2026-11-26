"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Field,
  FilterBar,
  PageHeader,
  SearchInput,
  StateRow,
} from "@/components/geo/section-ui";
import {
  DateText,
  ForbiddenPanel,
  Pagination,
} from "@/components/console/console-ui";
import {
  catk,
  listExchangeRates,
  type CatalogListFilters,
} from "@/lib/catalogs";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type {
  ExchangeRate,
  ExchangeRateSortField,
  SortOrder,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/** Past this age the rate is considered potentially stale (job lagging). */
const STALE_AFTER_MS = 48 * 60 * 60 * 1000;

/** Sortable column header: clicking toggles asc/desc for its field. */
function SortHead({
  field,
  sortBy,
  order,
  onSort,
  children,
}: {
  field: ExchangeRateSortField;
  sortBy: ExchangeRateSortField;
  order: SortOrder;
  onSort: (field: ExchangeRateSortField) => void;
  children: React.ReactNode;
}) {
  return (
    <TableHead>
      <button
        type="button"
        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
        onClick={() => onSort(field)}
      >
        {children}
        {sortBy === field &&
          (order === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          ))}
      </button>
    </TableHead>
  );
}

/**
 * NUMERIC(20,8): show up to 8 decimals, never round to 2 (BTC-like rates
 * carry many decimals). Tolerates a string payload if the backend serializes
 * the Decimal as text.
 */
function RateText({ value }: { value: number | string | null | undefined }) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground">—</span>;
  }
  const n = typeof value === "string" ? Number(value) : value;
  return (
    <span className="whitespace-nowrap font-mono text-sm">
      {Number.isFinite(n)
        ? n.toLocaleString("es-CL", { maximumFractionDigits: 8 })
        : String(value)}
    </span>
  );
}

/**
 * "hace X" computed from fetched_at against `now` (snapshotted at mount so
 * the render stays pure); amber styling when older than 48h.
 */
function FreshnessBadge({
  fetchedAt,
  now,
}: {
  fetchedAt: string | null | undefined;
  now: number;
}) {
  if (!fetchedAt) return null;
  const t = new Date(fetchedAt).getTime();
  if (Number.isNaN(t)) return null;
  const age = now - t;
  const mins = Math.max(0, Math.floor(age / 60000));
  const label =
    mins < 1
      ? "recién"
      : mins < 60
        ? `hace ${mins} min`
        : mins < 1440
          ? `hace ${Math.floor(mins / 60)} h`
          : `hace ${Math.floor(mins / 1440)} d`;
  const stale = age > STALE_AFTER_MS;
  return (
    <Badge
      variant={stale ? "outline" : "muted"}
      className={cn(
        stale &&
          "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
      )}
      title={fetchedAt}
    >
      {label}
    </Badge>
  );
}

export default function ExchangeRatesPage() {
  const { isReady, isSuperuser } = useAuth();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [sortBy, setSortBy] =
    useState<ExchangeRateSortField>("currency_code");
  const [order, setOrder] = useState<SortOrder>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  // Reference instant for the freshness badges (frozen at mount).
  const [now] = useState(() => Date.now());

  const filters: CatalogListFilters = {
    q: debouncedQ || undefined,
    sort_by: sortBy,
    order,
    page,
    page_size: pageSize,
  };
  const query = useQuery({
    queryKey: catk.exchangeRates(filters),
    queryFn: () => listExchangeRates(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  const toggleSort = (field: ExchangeRateSortField) => {
    if (sortBy === field) {
      setOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setOrder("asc");
    }
    resetPage();
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Tipos de cambio"
          description="Tasas de cambio vs USD (solo lectura; las actualiza un job desde el proveedor)."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  const sort = { sortBy, order, onSort: toggleSort };

  return (
    <div>
      <PageHeader
        title="Tipos de cambio"
        description="Tasas de cambio vs USD alimentadas por un job (OpenExchangeRates). Vista de solo lectura."
      />

      <FilterBar>
        <div className="sm:col-span-2">
          <Field label="Búsqueda">
            <SearchInput
              value={q}
              onChange={(v) => {
                setQ(v);
                resetPage();
              }}
              placeholder="Buscar por código de moneda o proveedor…"
            />
          </Field>
        </div>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead field="currency_code" {...sort}>
                Moneda
              </SortHead>
              <SortHead field="rate_from_usd" {...sort}>
                Tasa / USD
              </SortHead>
              <SortHead field="provider" {...sort}>
                Proveedor
              </SortHead>
              <SortHead field="provider_timestamp" {...sort}>
                Timestamp proveedor
              </SortHead>
              <SortHead field="fetched_at" {...sort}>
                Obtenida
              </SortHead>
              <SortHead field="updated_at" {...sort}>
                Actualizada
              </SortHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={6}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((r: ExchangeRate) => (
              <TableRow key={r.currency_code}>
                <TableCell>
                  <Badge variant="secondary" className="font-mono">
                    {r.currency_code}
                  </Badge>
                </TableCell>
                <TableCell>
                  <RateText value={r.rate_from_usd} />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {r.provider}
                </TableCell>
                <TableCell>
                  <DateText value={r.provider_timestamp} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <DateText value={r.fetched_at} />
                    <FreshnessBadge fetchedAt={r.fetched_at} now={now} />
                  </div>
                </TableCell>
                <TableCell>
                  <DateText value={r.updated_at} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Pagination
        page={query.data?.page ?? page}
        pageSize={query.data?.page_size ?? pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={(s) => {
          setPageSize(s);
          resetPage();
        }}
        isFetching={query.isFetching && !query.isLoading}
      />
    </div>
  );
}
