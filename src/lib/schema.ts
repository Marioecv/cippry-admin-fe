// Data-access layer for /admin/schema: introspección de los catálogos de
// Postgres (tablas, columnas, FK, constraints, índices). Todas las rutas
// requieren un Bearer token de superuser (lo exige el backend) y son de SOLO
// LECTURA — no existen POST/PATCH/DELETE ni acceso a las filas.
//
//   GET /admin/schema/tables?schema=&q=&include_views=true
//     -> {schema, items, total}  (sin paginar: devuelve el universo completo;
//        el filtrado fino y el orden se hacen en cliente)
//   GET /admin/schema/tables/<table>?schema=   -> SchemaTableDetail (404)
//   GET /admin/schema/graph?schema=            -> SchemaGraph
//
// `schema` solo acepta "public" (cualquier otro valor responde 400), por eso
// no se expone un selector y el default queda implícito.

import { apiFetch } from "./api";
import type {
  SchemaGraph,
  SchemaTableDetail,
  SchemaTablesResponse,
} from "./types";

export interface SchemaTablesFilters {
  q?: string;
  include_views?: boolean;
}

// ---------------------------------------------------------------------------
// Query keys. El schema solo cambia con migraciones: los consumidores usan un
// staleTime alto (SCHEMA_STALE_TIME) y no hay nada que invalidar.
// ---------------------------------------------------------------------------
export const schk = {
  tables: (f: SchemaTablesFilters = {}) =>
    ["schema-tables", { ...f }] as const,
  table: (table: string) => ["schema-table", table] as const,
  graph: ["schema-graph"] as const,
};

/** 5 minutos: la estructura solo se mueve cuando corre una migración. */
export const SCHEMA_STALE_TIME = 5 * 60 * 1000;

export function listSchemaTables(f: SchemaTablesFilters = {}) {
  return apiFetch<SchemaTablesResponse>("/admin/schema/tables", {
    query: {
      q: f.q,
      include_views: f.include_views ? "true" : undefined,
    },
  });
}

export function getSchemaTable(table: string) {
  return apiFetch<SchemaTableDetail>(
    `/admin/schema/tables/${encodeURIComponent(table)}`
  );
}

export function getSchemaGraph() {
  return apiFetch<SchemaGraph>("/admin/schema/graph");
}
