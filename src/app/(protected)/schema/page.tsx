"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Database, Network, Table2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, SearchInput } from "@/components/geo/section-ui";
import {
  BoolCell,
  ErrorPanel,
  ForbiddenPanel,
  InlineNotice,
  Panel,
  SectionSpinner,
} from "@/components/console/console-ui";
import { GraphOverview } from "@/components/schema/graph-overview";
import { RelationsDiagram } from "@/components/schema/relations-diagram";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import {
  SCHEMA_STALE_TIME,
  getSchemaGraph,
  getSchemaTable,
  listSchemaTables,
  schk,
} from "@/lib/schema";
import type {
  SchemaColumn,
  SchemaTableDetail,
  SchemaTableKind,
  SchemaTableSummary,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<SchemaTableKind, string> = {
  table: "tabla",
  partitioned_table: "tabla particionada",
  view: "vista",
  materialized_view: "vista materializada",
  foreign_table: "tabla foránea",
};

/**
 * pg_class.reltuples: estimación del planner, no un COUNT(*). Llega null
 * cuando la tabla nunca pasó por ANALYZE.
 */
function RowsEstimate({ value }: { value: number | null }) {
  if (value == null) {
    return (
      <span
        className="text-muted-foreground"
        title="Sin estimación: la tabla nunca pasó por ANALYZE."
      >
        filas: sin estimar
      </span>
    );
  }
  return (
    <span title="Estimado del planner (pg_class.reltuples); no es un COUNT(*).">
      ≈ {value.toLocaleString("es-CL")} filas
    </span>
  );
}

export default function SchemaPage() {
  return (
    <Suspense fallback={null}>
      <SchemaSection />
    </Suspense>
  );
}

function SchemaSection() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isReady, isSuperuser } = useAuth();

  const selected = searchParams.get("table");
  const isGraphView = searchParams.get("view") === "graph";

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [includeViews, setIncludeViews] = useState(false);

  // El endpoint no pagina: trae el universo completo (hoy 63 tablas) y el
  // filtro fino se resuelve en cliente. El schema solo cambia con
  // migraciones, de ahí el staleTime alto.
  const tables = useQuery({
    queryKey: schk.tables({ include_views: includeViews }),
    queryFn: () => listSchemaTables({ include_views: includeViews }),
    enabled: isSuperuser,
    staleTime: SCHEMA_STALE_TIME,
  });

  const detail = useQuery({
    queryKey: schk.table(selected ?? ""),
    queryFn: () => getSchemaTable(selected!),
    enabled: isSuperuser && !!selected,
    staleTime: SCHEMA_STALE_TIME,
  });

  const graph = useQuery({
    queryKey: schk.graph,
    queryFn: getSchemaGraph,
    enabled: isSuperuser && isGraphView,
    staleTime: SCHEMA_STALE_TIME,
  });

  const items = useMemo(() => {
    const all = tables.data?.items ?? [];
    const needle = debouncedQ.trim().toLowerCase();
    const filtered = needle
      ? all.filter((t) => t.table.toLowerCase().includes(needle))
      : all;
    return [...filtered].sort((a, b) => a.table.localeCompare(b.table));
  }, [tables.data, debouncedQ]);

  // La URL es la fuente de verdad de la tabla seleccionada, así los enlaces
  // entre tablas funcionan con back/forward del browser.
  const hrefFor = (table: string) =>
    `/schema?table=${encodeURIComponent(table)}`;
  const selectTable = (table: string) => router.push(hrefFor(table));

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Estructura de la base"
          description="Tablas, columnas y relaciones del schema public (solo lectura)."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Estructura de la base"
        description="Introspección de solo lectura del schema public: tablas, columnas, FK, constraints e índices. No expone el contenido de las filas."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant={isGraphView ? "outline" : "secondary"}
          size="sm"
          onClick={() =>
            router.push(selected ? hrefFor(selected) : "/schema")
          }
        >
          <Table2 />
          Detalle de tabla
        </Button>
        <Button
          variant={isGraphView ? "secondary" : "outline"}
          size="sm"
          onClick={() =>
            router.push(
              selected
                ? `${hrefFor(selected)}&view=graph`
                : "/schema?view=graph"
            )
          }
        >
          <Network />
          Ver diagrama completo
        </Button>
      </div>

      {isGraphView ? (
        graph.isLoading ? (
          <SectionSpinner />
        ) : graph.error ? (
          <ErrorPanel error={graph.error} />
        ) : graph.data ? (
          <GraphOverview
            graph={graph.data}
            selected={selected}
            onSelectTable={selectTable}
          />
        ) : null
      ) : (
        <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <TableList
            items={items}
            total={tables.data?.total ?? 0}
            selected={selected}
            isLoading={tables.isLoading}
            error={tables.error}
            q={q}
            onQChange={setQ}
            includeViews={includeViews}
            onIncludeViewsChange={setIncludeViews}
            hrefFor={hrefFor}
          />

          <div className="min-w-0">
            {!selected ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border bg-card py-16 text-center text-sm text-muted-foreground">
                <Database className="h-6 w-6" />
                <p>Elige una tabla de la lista para ver su estructura.</p>
              </div>
            ) : detail.isLoading ? (
              <SectionSpinner />
            ) : detail.error ? (
              <ErrorPanel error={detail.error} />
            ) : detail.data ? (
              <TableDetail detail={detail.data} onSelectTable={selectTable} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

function TableList({
  items,
  total,
  selected,
  isLoading,
  error,
  q,
  onQChange,
  includeViews,
  onIncludeViewsChange,
  hrefFor,
}: {
  items: SchemaTableSummary[];
  total: number;
  selected: string | null;
  isLoading: boolean;
  error: unknown;
  q: string;
  onQChange: (v: string) => void;
  includeViews: boolean;
  onIncludeViewsChange: (v: boolean) => void;
  hrefFor: (table: string) => string;
}) {
  return (
    <div className="flex max-h-[calc(100vh-13rem)] flex-col rounded-lg border bg-card lg:sticky lg:top-4">
      <div className="space-y-2 border-b p-3">
        <SearchInput
          value={q}
          onChange={onQChange}
          placeholder="Buscar tabla…"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            Incluir vistas
          </span>
          <Switch
            checked={includeViews}
            onCheckedChange={onIncludeViewsChange}
            aria-label="Incluir vistas y vistas materializadas"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {items.length} de {total} objetos
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {isLoading ? (
          <SectionSpinner />
        ) : error ? (
          <div className="p-2">
            <ErrorPanel error={error} />
          </div>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Sin coincidencias.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {items.map((t) => (
              <li key={t.table}>
                <Link
                  href={hrefFor(t.table)}
                  scroll={false}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 transition-colors",
                    t.table === selected
                      ? "bg-secondary text-secondary-foreground"
                      : "hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <span className="min-w-0 truncate font-mono text-xs">
                    {t.table}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-muted-foreground">
                    <span title={`${t.columns_count} columnas`}>
                      {t.columns_count}c
                    </span>
                    <span title={`${t.foreign_keys_count} FK salientes`}>
                      ↗{t.foreign_keys_count}
                    </span>
                    <span title={`${t.referenced_by_count} FK entrantes`}>
                      ↙{t.referenced_by_count}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TableDetail({
  detail,
  onSelectTable,
}: {
  detail: SchemaTableDetail;
  onSelectTable: (table: string) => void;
}) {
  const pk = new Set(detail.primary_key);

  // columna -> FK en las que participa, emparejando columns[i] con
  // ref_columns[i] (el backend soporta FK compuestas).
  const fkByColumn = new Map<
    string,
    { table: string; column: string; name: string }[]
  >();
  for (const fk of detail.foreign_keys) {
    fk.columns.forEach((column, i) => {
      const entry = {
        table: fk.ref_table,
        column: fk.ref_columns[i] ?? "?",
        name: fk.name,
      };
      fkByColumn.set(column, [...(fkByColumn.get(column) ?? []), entry]);
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-mono text-lg font-semibold">{detail.table}</h2>
          <Badge variant="muted">{KIND_LABEL[detail.kind] ?? detail.kind}</Badge>
          <Badge variant="outline">{detail.schema}</Badge>
        </div>
        <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
          <RowsEstimate value={detail.rows_estimate} />
          <span>{detail.columns.length} columnas</span>
          <span>{detail.foreign_keys.length} FK salientes</span>
          <span>{detail.referenced_by.length} FK entrantes</span>
          <span>
            PK:{" "}
            {detail.primary_key.length
              ? detail.primary_key.join(", ")
              : "sin PK"}
          </span>
        </p>
        {detail.comment && (
          <p className="mt-2 text-sm">{detail.comment}</p>
        )}
      </div>

      <Panel
        title="Columnas"
        description="Tipos ya renderizados por Postgres; los enum muestran sus valores al pasar el cursor."
      >
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Columna</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Nulo</TableHead>
                <TableHead>Default</TableHead>
                <TableHead>Marcas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {detail.columns.map((column) => (
                <ColumnRow
                  key={column.name}
                  column={column}
                  isPk={pk.has(column.name)}
                  fks={fkByColumn.get(column.name) ?? []}
                  onSelectTable={onSelectTable}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      </Panel>

      <Panel
        title="Diagrama de relaciones"
        description="Vecindad a un salto; cada caja navega a esa tabla."
      >
        <RelationsDiagram detail={detail} onSelectTable={onSelectTable} />
      </Panel>

      <Panel title="Constraints" description="UNIQUE y CHECK de la tabla.">
        {detail.constraints.length === 0 ? (
          <EmptyHint>Sin constraints UNIQUE ni CHECK.</EmptyHint>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Columnas</TableHead>
                  <TableHead>Definición</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.constraints.map((c) => (
                  <TableRow key={c.name}>
                    <TableCell className="font-mono text-xs">
                      {c.name}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={c.kind === "unique" ? "secondary" : "muted"}
                      >
                        {c.kind}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {c.columns?.length ? c.columns.join(", ") : "—"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.definition}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>

      <Panel title="Índices">
        {detail.indexes.length === 0 ? (
          <EmptyHint>Sin índices.</EmptyHint>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Definición</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.indexes.map((index) => (
                  <TableRow key={index.name}>
                    <TableCell className="font-mono text-xs">
                      {index.name}
                    </TableCell>
                    <TableCell className="space-x-1 whitespace-nowrap">
                      {index.is_primary && <Badge>PK</Badge>}
                      {index.is_unique && !index.is_primary && (
                        <Badge variant="secondary">único</Badge>
                      )}
                      {!index.is_unique && !index.is_primary && (
                        <Badge variant="muted">índice</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {index.definition}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function ColumnRow({
  column,
  isPk,
  fks,
  onSelectTable,
}: {
  column: SchemaColumn;
  isPk: boolean;
  fks: { table: string; column: string; name: string }[];
  onSelectTable: (table: string) => void;
}) {
  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{column.name}</TableCell>
      <TableCell className="space-x-1 whitespace-nowrap">
        <span className="font-mono text-xs">{column.type}</span>
        {column.type_kind === "enum" && column.enum_values?.length ? (
          <Badge
            variant="outline"
            title={column.enum_values.join(", ")}
            className="cursor-help"
          >
            enum ({column.enum_values.length})
          </Badge>
        ) : null}
      </TableCell>
      <TableCell>
        <BoolCell value={column.nullable} />
      </TableCell>
      <TableCell
        className="max-w-[16rem] font-mono text-xs text-muted-foreground"
        title={column.default_expr ?? undefined}
      >
        <span className="block truncate">{column.default_expr ?? "—"}</span>
      </TableCell>
      <TableCell className="space-x-1 whitespace-nowrap">
        {isPk && <Badge>PK</Badge>}
        {fks.map((fk) => (
          <button
            key={fk.name}
            type="button"
            onClick={() => onSelectTable(fk.table)}
            title={`${fk.name} → ${fk.table}.${fk.column}`}
          >
            <Badge variant="secondary" className="cursor-pointer">
              FK → {fk.table}
              <ArrowUpRight className="ml-0.5 h-3 w-3" />
            </Badge>
          </button>
        ))}
        {column.is_identity && <Badge variant="muted">identity</Badge>}
        {column.is_generated && <Badge variant="muted">generated</Badge>}
      </TableCell>
    </TableRow>
  );
}

function EmptyHint({ children }: { children: React.ReactNode }) {
  return <InlineNotice>{children}</InlineNotice>;
}
