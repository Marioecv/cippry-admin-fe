"use client";

import { Unlink } from "lucide-react";

import type { SchemaTableDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

// Diagrama de vecindad (1 salto) dibujado a mano en SVG: la tabla actual al
// centro, quienes la referencian a la izquierda y las tablas que referencia a
// la derecha. Pintar las 63 tablas con auto-layout sería una maraña ilegible,
// por eso el alcance es deliberadamente local y se navega salto a salto.

const PAD = 12;
const BOX_W = 210;
const BOX_H = 44;
const V_GAP = 12;
const COL_GAP = 150;
const CENTER_W = 230;
const HEADER_H = 26;
const ROW_H = 16;

const LEFT_X = PAD;
const CENTER_X = LEFT_X + BOX_W + COL_GAP;
const RIGHT_X = CENTER_X + CENTER_W + COL_GAP;
const WIDTH = RIGHT_X + BOX_W + PAD;

type Tone = "neutral" | "cascade" | "set" | "restrict";

const TONES: Tone[] = ["neutral", "cascade", "set", "restrict"];

const EDGE_STROKE: Record<Tone, string> = {
  neutral: "stroke-muted-foreground/60",
  cascade: "stroke-rose-500",
  set: "stroke-amber-500",
  restrict: "stroke-sky-500",
};

const EDGE_DASH: Record<Tone, string | undefined> = {
  neutral: undefined,
  cascade: undefined,
  set: "6 3",
  restrict: "2 3",
};

const MARKER_FILL: Record<Tone, string> = {
  neutral: "fill-muted-foreground/60",
  cascade: "fill-rose-500",
  set: "fill-amber-500",
  restrict: "fill-sky-500",
};

const LABEL_FILL: Record<Tone, string> = {
  neutral: "fill-muted-foreground",
  cascade: "fill-rose-600 dark:fill-rose-400",
  set: "fill-amber-600 dark:fill-amber-400",
  restrict: "fill-sky-600 dark:fill-sky-400",
};

/** Las acciones ya llegan traducidas por el backend ("NO ACTION", "CASCADE"…). */
function toneFor(action: string): Tone {
  switch (action.toUpperCase()) {
    case "CASCADE":
      return "cascade";
    case "SET NULL":
    case "SET DEFAULT":
      return "set";
    case "RESTRICT":
      return "restrict";
    default:
      return "neutral";
  }
}

function truncate(value: string, max: number) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/** Empareja por índice: el backend soporta FK compuestas. */
function pairLabel(from: string[], to: string[]) {
  return from.map((c, i) => `${c} → ${to[i] ?? "?"}`).join(", ");
}

interface Side {
  key: string;
  table: string;
  columnsLabel: string;
  edgeLabel: string;
  tone: Tone;
  title: string;
  /** Columna de la tabla central donde se ancla la arista. */
  anchorColumn: string | undefined;
}

function NodeBox({
  x,
  y,
  title,
  subtitle,
  tooltip,
  onClick,
}: {
  x: number;
  y: number;
  title: string;
  subtitle: string;
  tooltip: string;
  onClick: () => void;
}) {
  return (
    <g
      className="cursor-pointer"
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <title>{tooltip}</title>
      <rect
        x={x}
        y={y}
        width={BOX_W}
        height={BOX_H}
        rx={8}
        className="fill-card stroke-border hover:fill-accent"
        strokeWidth={1}
      />
      <text
        x={x + 10}
        y={y + 18}
        className="fill-foreground font-mono text-[11px]"
      >
        {truncate(title, 28)}
      </text>
      <text
        x={x + 10}
        y={y + 33}
        className="fill-muted-foreground font-mono text-[10px]"
      >
        {truncate(subtitle, 32)}
      </text>
    </g>
  );
}

function Edge({
  x1,
  y1,
  x2,
  y2,
  tone,
  label,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tone: Tone;
  label: string;
}) {
  const dx = Math.max(40, (x2 - x1) / 2);
  return (
    <g>
      <path
        d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
        fill="none"
        strokeWidth={1.5}
        strokeDasharray={EDGE_DASH[tone]}
        markerEnd={`url(#schema-arrow-${tone})`}
        className={EDGE_STROKE[tone]}
      />
      {label && (
        <text
          x={(x1 + x2) / 2}
          y={(y1 + y2) / 2 - 5}
          textAnchor="middle"
          className={cn("font-mono text-[9px]", LABEL_FILL[tone])}
        >
          {truncate(label, 24)}
        </text>
      )}
    </g>
  );
}

export function RelationsDiagram({
  detail,
  onSelectTable,
}: {
  detail: SchemaTableDetail;
  onSelectTable: (table: string) => void;
}) {
  // Izquierda: FK entrantes (otras tablas -> esta). El on_delete es la
  // información crítica acá: un CASCADE define el impacto real de un borrado.
  const incoming: Side[] = detail.referenced_by.map((ref) => ({
    key: `in-${ref.name}`,
    table: ref.table,
    columnsLabel: ref.columns.join(", "),
    edgeLabel:
      ref.on_delete.toUpperCase() === "NO ACTION"
        ? ""
        : `ON DELETE ${ref.on_delete}`,
    tone: toneFor(ref.on_delete),
    title: `${ref.table}.${ref.columns.join(", ")} → ${detail.table}.${ref.ref_columns.join(", ")} · ${ref.name} · ON UPDATE ${ref.on_update} · ON DELETE ${ref.on_delete}`,
    anchorColumn: ref.ref_columns[0],
  }));

  // Derecha: FK salientes (esta tabla -> otras).
  const outgoing: Side[] = detail.foreign_keys.map((fk) => ({
    key: `out-${fk.name}`,
    table: fk.ref_table,
    columnsLabel: fk.ref_columns.join(", "),
    edgeLabel: pairLabel(fk.columns, fk.ref_columns),
    tone: toneFor(fk.on_delete),
    title: `${detail.table}.${fk.columns.join(", ")} → ${fk.ref_table}.${fk.ref_columns.join(", ")} · ${fk.name} · ON UPDATE ${fk.on_update} · ON DELETE ${fk.on_delete}`,
    anchorColumn: fk.columns[0],
  }));

  if (!incoming.length && !outgoing.length) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-md border border-dashed py-10 text-center text-sm text-muted-foreground">
        <Unlink className="h-5 w-5" />
        <p>
          <span className="font-mono">{detail.table}</span> no participa en
          ninguna foreign key, ni como origen ni como destino.
        </p>
      </div>
    );
  }

  // La caja central lista solo las columnas que participan en alguna FK, en
  // el orden en que llegan las columnas de la tabla.
  const fkColumns = new Set<string>();
  for (const fk of detail.foreign_keys) fk.columns.forEach((c) => fkColumns.add(c));
  for (const ref of detail.referenced_by)
    ref.ref_columns.forEach((c) => fkColumns.add(c));
  const centerColumns = detail.columns
    .map((c) => c.name)
    .filter((name) => fkColumns.has(name));

  const centerH = Math.max(
    BOX_H,
    HEADER_H + centerColumns.length * ROW_H + 8
  );
  const colHeight = (n: number) => (n ? n * BOX_H + (n - 1) * V_GAP : 0);
  const contentH = Math.max(
    colHeight(incoming.length),
    colHeight(outgoing.length),
    centerH
  );
  const height = contentH + PAD * 2;

  const topFor = (n: number) => PAD + (contentH - colHeight(n)) / 2;
  const leftTop = topFor(incoming.length);
  const rightTop = topFor(outgoing.length);
  const centerTop = PAD + (contentH - centerH) / 2;

  const anchorY = (column: string | undefined) => {
    const index = column ? centerColumns.indexOf(column) : -1;
    if (index < 0) return centerTop + centerH / 2;
    return centerTop + HEADER_H + index * ROW_H + ROW_H / 2;
  };

  return (
    <div className="space-y-3">
      <div className="overflow-auto rounded-md border bg-background">
        <svg
          viewBox={`0 0 ${WIDTH} ${height}`}
          width={WIDTH}
          height={height}
          role="img"
          aria-label={`Relaciones de ${detail.table}`}
          className="max-w-none"
        >
          <defs>
            {TONES.map((tone) => (
              <marker
                key={tone}
                id={`schema-arrow-${tone}`}
                viewBox="0 0 8 8"
                refX={7}
                refY={4}
                markerWidth={6}
                markerHeight={6}
                orient="auto-start-reverse"
              >
                <path d="M0,0 L8,4 L0,8 z" className={MARKER_FILL[tone]} />
              </marker>
            ))}
          </defs>

          {incoming.map((item, i) => {
            const y = leftTop + i * (BOX_H + V_GAP);
            return (
              <Edge
                key={`edge-${item.key}`}
                x1={LEFT_X + BOX_W}
                y1={y + BOX_H / 2}
                x2={CENTER_X}
                y2={anchorY(item.anchorColumn)}
                tone={item.tone}
                label={item.edgeLabel}
              />
            );
          })}
          {outgoing.map((item, i) => {
            const y = rightTop + i * (BOX_H + V_GAP);
            return (
              <Edge
                key={`edge-${item.key}`}
                x1={CENTER_X + CENTER_W}
                y1={anchorY(item.anchorColumn)}
                x2={RIGHT_X}
                y2={y + BOX_H / 2}
                tone={item.tone}
                label={item.edgeLabel}
              />
            );
          })}

          {incoming.map((item, i) => (
            <NodeBox
              key={item.key}
              x={LEFT_X}
              y={leftTop + i * (BOX_H + V_GAP)}
              title={item.table}
              subtitle={item.columnsLabel}
              tooltip={item.title}
              onClick={() => onSelectTable(item.table)}
            />
          ))}
          {outgoing.map((item, i) => (
            <NodeBox
              key={item.key}
              x={RIGHT_X}
              y={rightTop + i * (BOX_H + V_GAP)}
              title={item.table}
              subtitle={item.columnsLabel}
              tooltip={item.title}
              onClick={() => onSelectTable(item.table)}
            />
          ))}

          <rect
            x={CENTER_X}
            y={centerTop}
            width={CENTER_W}
            height={centerH}
            rx={8}
            className="fill-secondary stroke-primary"
            strokeWidth={1.5}
          />
          <text
            x={CENTER_X + 10}
            y={centerTop + 17}
            className="fill-secondary-foreground font-mono text-[12px] font-semibold"
          >
            {truncate(detail.table, 28)}
          </text>
          {centerColumns.map((name, i) => (
            <text
              key={name}
              x={CENTER_X + 14}
              y={centerTop + HEADER_H + i * ROW_H + 11}
              className="fill-secondary-foreground font-mono text-[10px]"
            >
              {truncate(name, 30)}
            </text>
          ))}
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          Izquierda: <strong className="font-medium">me referencian</strong> (
          {incoming.length}) · Derecha:{" "}
          <strong className="font-medium">yo referencio</strong> (
          {outgoing.length}). La flecha va siempre de la FK hacia la tabla
          referenciada.
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-rose-500" /> CASCADE
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-amber-500" /> SET NULL /
          DEFAULT
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-sky-500" /> RESTRICT
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-0.5 w-5 bg-muted-foreground/60" /> NO
          ACTION
        </span>
      </div>
    </div>
  );
}
