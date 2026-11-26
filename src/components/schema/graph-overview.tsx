"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { SearchInput } from "@/components/geo/section-ui";
import type { SchemaEdge, SchemaGraph } from "@/lib/types";
import { cn } from "@/lib/utils";

// Vista global del ER, secundaria y opt-in. Dibujar 63 nodos y 83 aristas con
// auto-layout no se lee: en su lugar el grafo se parte en sus componentes
// conexos (union-find) y cada uno se lista con sus tablas y sus aristas.

interface Component {
  id: string;
  tables: string[];
  edges: SchemaEdge[];
}

function connectedComponents(graph: SchemaGraph): Component[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x);
    if (p === undefined || p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  for (const node of graph.nodes) parent.set(node, node);
  for (const edge of graph.edges) {
    // Las aristas pueden tocar tablas ausentes de `nodes` solo si el backend
    // cambiara de contrato; registrarlas igual mantiene el union-find total.
    if (!parent.has(edge.from_table)) parent.set(edge.from_table, edge.from_table);
    if (!parent.has(edge.to_table)) parent.set(edge.to_table, edge.to_table);
    union(edge.from_table, edge.to_table);
  }

  const byRoot = new Map<string, Component>();
  const ensure = (root: string): Component => {
    let c = byRoot.get(root);
    if (!c) {
      c = { id: root, tables: [], edges: [] };
      byRoot.set(root, c);
    }
    return c;
  };
  for (const node of parent.keys()) ensure(find(node)).tables.push(node);
  for (const edge of graph.edges) ensure(find(edge.from_table)).edges.push(edge);

  return [...byRoot.values()]
    .map((c) => ({ ...c, tables: [...c.tables].sort() }))
    .sort(
      (a, b) => b.tables.length - a.tables.length || a.id.localeCompare(b.id)
    );
}

function edgeLabel(edge: SchemaEdge) {
  const pairs = edge.from_columns
    .map((c, i) => `${c} → ${edge.to_columns[i] ?? "?"}`)
    .join(", ");
  return `${edge.from_table}.${pairs} → ${edge.to_table}`;
}

export function GraphOverview({
  graph,
  selected,
  onSelectTable,
}: {
  graph: SchemaGraph;
  selected: string | null;
  onSelectTable: (table: string) => void;
}) {
  const [q, setQ] = useState("");
  const components = useMemo(() => connectedComponents(graph), [graph]);

  const needle = q.trim().toLowerCase();
  const visible = needle
    ? components.filter((c) =>
        c.tables.some((t) => t.toLowerCase().includes(needle))
      )
    : components;

  const linked = visible.filter((c) => c.edges.length > 0);
  const isolated = visible.filter((c) => c.edges.length === 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Filtrar componentes por tabla…"
          className="w-full sm:w-80"
        />
        <p className="text-xs text-muted-foreground">
          {graph.nodes.length} tablas · {graph.total_edges} relaciones ·{" "}
          {components.filter((c) => c.edges.length).length} componentes conexos
        </p>
      </div>

      {linked.map((component) => (
        <section key={component.id} className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">
              Componente de {component.tables.length} tabla
              {component.tables.length === 1 ? "" : "s"}
            </h3>
            <Badge variant="muted">{component.edges.length} relaciones</Badge>
          </div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {component.tables.map((table) => (
              <button
                key={table}
                type="button"
                onClick={() => onSelectTable(table)}
                className={cn(
                  "rounded-md border px-2 py-0.5 font-mono text-xs transition-colors hover:bg-accent hover:text-accent-foreground",
                  table === selected &&
                    "border-primary bg-secondary text-secondary-foreground",
                  needle &&
                    table.toLowerCase().includes(needle) &&
                    "ring-1 ring-ring"
                )}
              >
                {table}
              </button>
            ))}
          </div>
          <ul className="space-y-0.5 font-mono text-[11px] text-muted-foreground">
            {component.edges.map((edge) => (
              <li key={edge.name} title={`${edge.name} · ON DELETE ${edge.on_delete}`}>
                {edgeLabel(edge)}
                {edge.on_delete.toUpperCase() !== "NO ACTION" && (
                  <span className="ml-2 text-rose-600 dark:text-rose-400">
                    ON DELETE {edge.on_delete}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {isolated.length > 0 && (
        <section className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 text-sm font-semibold">
            Sin relaciones ({isolated.length})
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {isolated.map((component) => (
              <button
                key={component.id}
                type="button"
                onClick={() => onSelectTable(component.tables[0])}
                className={cn(
                  "rounded-md border px-2 py-0.5 font-mono text-xs transition-colors hover:bg-accent hover:text-accent-foreground",
                  component.tables[0] === selected &&
                    "border-primary bg-secondary text-secondary-foreground"
                )}
              >
                {component.tables[0]}
              </button>
            ))}
          </div>
        </section>
      )}

      {visible.length === 0 && (
        <p className="rounded-lg border bg-card py-10 text-center text-sm text-muted-foreground">
          Ninguna tabla coincide con el filtro.
        </p>
      )}
    </div>
  );
}
