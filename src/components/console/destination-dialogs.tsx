"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FkSelect } from "@/components/geo/fk-select";
import { Field } from "@/components/geo/section-ui";
import {
  ConfirmDialog,
  FieldError,
  InlineNotice,
} from "@/components/console/console-ui";
import {
  DestinationGeoFields,
  EMPTY_GEO_SELECTION,
  FA_STYLE_OPTIONS,
  FaIconPreview,
  computeDestinationDisplay,
  geoSelectionFromDetail,
  normalizeFaColor,
  type GeoSelection,
} from "@/components/console/destination-ui";
import {
  createDestination,
  deleteDestination,
  renameDestination,
} from "@/lib/console";
import { ApiError } from "@/lib/api";
import type {
  DestinationDetail,
  DestinationRenameBody,
} from "@/lib/types";

const toId = (v: string) => (v === "" ? null : Number(v));

/** Invalidate every destination query after a write (list + detail + props). */
function invalidateDestinations(
  qc: ReturnType<typeof useQueryClient>,
  display?: string
) {
  qc.invalidateQueries({ queryKey: ["destinations"] });
  if (display) {
    qc.invalidateQueries({ queryKey: ["destination", display] });
    qc.invalidateQueries({ queryKey: ["destination-properties", display] });
  }
}

// ---------------------------------------------------------------------------
// Editorial fields (the only free-text part of a destination)
// ---------------------------------------------------------------------------
export interface EditorialState {
  destination_for: string;
  fa_icon: string;
  fa_style: string;
  fa_color: string;
}

export const EMPTY_EDITORIAL: EditorialState = {
  destination_for: "",
  fa_icon: "",
  fa_style: "",
  fa_color: "",
};

export function EditorialFields({
  value,
  onChange,
  idPrefix,
}: {
  value: EditorialState;
  onChange: (v: EditorialState) => void;
  idPrefix: string;
}) {
  const patch = (p: Partial<EditorialState>) => onChange({ ...value, ...p });
  return (
    <>
      <div className="sm:col-span-2">
        <Field label="Texto del destino" htmlFor={`${idPrefix}-for`}>
          <Textarea
            id={`${idPrefix}-for`}
            value={value.destination_for}
            onChange={(e) => patch({ destination_for: e.target.value })}
            placeholder="Ej: Zona ideal para vacaciones"
          />
        </Field>
      </div>
      <Field label="Icono (fa_icon)" htmlFor={`${idPrefix}-icon`}>
        <Input
          id={`${idPrefix}-icon`}
          value={value.fa_icon}
          onChange={(e) => patch({ fa_icon: e.target.value })}
          placeholder="mountain"
        />
      </Field>
      <Field label="Estilo (fa_style)">
        <FkSelect
          value={value.fa_style}
          onChange={(v) => patch({ fa_style: v })}
          options={FA_STYLE_OPTIONS}
          allowAll
          allLabel="(por defecto)"
          placeholder="Por defecto"
        />
      </Field>
      <Field label="Color (hex sin #)" htmlFor={`${idPrefix}-color`}>
        <Input
          id={`${idPrefix}-color`}
          value={value.fa_color}
          onChange={(e) => patch({ fa_color: e.target.value })}
          placeholder="0ea5e9"
          className="font-mono"
        />
      </Field>
      <Field label="Previsualización">
        <div className="flex h-9 items-center">
          <FaIconPreview
            icon={value.fa_icon}
            style={value.fa_style}
            color={normalizeFaColor(value.fa_color)}
          />
        </div>
      </Field>
    </>
  );
}

/** Read-only preview of the display the backend will derive from the IDs. */
function DisplayPreview({
  selection,
  label = "Se guardará como:",
}: {
  selection: GeoSelection;
  label?: string;
}) {
  const preview = computeDestinationDisplay(selection);
  return (
    <div className="sm:col-span-2">
      <Field label={`${label} (calculado, no editable)`}>
        <Input
          value={preview || "—"}
          readOnly
          disabled
          className="font-medium"
        />
      </Field>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export function CreateDestinationDialog({
  onClose,
}: {
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [geo, setGeo] = useState<GeoSelection>(EMPTY_GEO_SELECTION);
  const [editorial, setEditorial] = useState<EditorialState>(EMPTY_EDITORIAL);
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createDestination({
        country_id: Number(geo.country_id),
        admin_area_1_id: Number(geo.admin_area_1_id),
        // The backend nulls admin_area_2_id when a municipality is set.
        admin_area_2_id: geo.municipality_id
          ? null
          : toId(geo.admin_area_2_id),
        municipality_id: toId(geo.municipality_id),
        place_id: toId(geo.place_id),
        // Editorial part is optional: omit empty fields so backend defaults apply.
        ...(editorial.destination_for.trim()
          ? { destination_for: editorial.destination_for.trim() }
          : {}),
        ...(editorial.fa_icon.trim()
          ? { fa_icon: editorial.fa_icon.trim() }
          : {}),
        ...(editorial.fa_style ? { fa_style: editorial.fa_style } : {}),
        ...(normalizeFaColor(editorial.fa_color)
          ? { fa_color: normalizeFaColor(editorial.fa_color) }
          : {}),
      }),
    onSuccess: (created) => {
      toast.success(`Destino “${created.destination_display}” creado.`);
      invalidateDestinations(qc, created.destination_display);
      onClose();
    },
    onError: (err) =>
      setLocalError(
        err instanceof Error ? err.message : "No se pudo crear el destino."
      ),
  });

  const canSave = Boolean(geo.country_id && geo.admin_area_1_id);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nuevo destino</DialogTitle>
          <DialogDescription>
            El display se deriva de la jerarquía geográfica: no se escribe a
            mano.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            setLocalError(null);
            mutation.mutate();
          }}
        >
          <DestinationGeoFields value={geo} onChange={setGeo} />
          <DisplayPreview selection={geo} />
          <EditorialFields
            value={editorial}
            onChange={setEditorial}
            idPrefix="new-dest"
          />
          <div className="sm:col-span-2">
            <FieldError message={localError} />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!canSave || mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Rename (changes the hierarchy, and with it the display)
// ---------------------------------------------------------------------------
export function RenameDestinationDialog({
  destination,
  onClose,
  onRenamed,
}: {
  destination: DestinationDetail;
  onClose: () => void;
  onRenamed?: (newDisplay: string) => void;
}) {
  const qc = useQueryClient();
  const [geo, setGeo] = useState<GeoSelection>(() =>
    geoSelectionFromDetail(destination)
  );
  const [localError, setLocalError] = useState<string | null>(null);
  // Set when the backend answers 409: the resulting display already exists.
  const [conflict, setConflict] = useState<string | null>(null);

  const body = (merge: boolean): DestinationRenameBody => ({
    country_id: toId(geo.country_id),
    admin_area_1_id: toId(geo.admin_area_1_id),
    admin_area_2_id: geo.municipality_id ? null : toId(geo.admin_area_2_id),
    municipality_id: toId(geo.municipality_id),
    place_id: toId(geo.place_id),
    ...(merge ? { merge: true } : {}),
  });

  const mutation = useMutation({
    mutationFn: (merge: boolean) =>
      renameDestination(destination.destination_display, body(merge)),
    onSuccess: (res) => {
      const count = res.properties_updated?.length ?? 0;
      toast.success(
        `${res.merged ? "Destinos fusionados" : "Destino renombrado"}: “${res.destination.destination_display}”. ${count} propiedad(es) actualizada(s).`
      );
      invalidateDestinations(qc, destination.destination_display);
      invalidateDestinations(qc, res.destination.destination_display);
      setConflict(null);
      onRenamed?.(res.destination.destination_display);
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.kind === "conflict") {
        const existing =
          (err.body as { destination_display?: string })?.destination_display ??
          null;
        setConflict(existing ?? "");
        setLocalError(err.message);
        return;
      }
      setConflict(null);
      setLocalError(
        err instanceof Error ? err.message : "No se pudo renombrar el destino."
      );
    },
  });

  const canSave = Boolean(geo.country_id && geo.admin_area_1_id);

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Renombrar destino</DialogTitle>
            <DialogDescription>
              {destination.destination_display}
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              setLocalError(null);
              mutation.mutate(false);
            }}
          >
            <DestinationGeoFields value={geo} onChange={setGeo} />
            <DisplayPreview selection={geo} label="Nuevo display:" />
            <div className="sm:col-span-2">
              <InlineNotice tone="warning">
                Se reapuntarán las{" "}
                <strong>{destination.properties_count}</strong> propiedad(es)
                que usan este destino y se resincronizará el buscador (asíncrono).
              </InlineNotice>
            </div>
            <div className="sm:col-span-2">
              <FieldError message={localError} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!canSave || mutation.isPending}>
                {mutation.isPending && <Loader2 className="animate-spin" />}
                Renombrar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {conflict !== null && (
        <ConfirmDialog
          title="¿Fusionar destinos?"
          description={
            <>
              {conflict
                ? `El destino “${conflict}” ya existe. `
                : "El destino resultante ya existe. "}
              Al fusionar, las propiedades pasan al destino existente (que
              conserva su parte editorial) y la fila actual se elimina.
            </>
          }
          confirmLabel="Fusionar"
          destructive
          pending={mutation.isPending}
          onConfirm={() => mutation.mutate(true)}
          onClose={() => setConflict(null)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Delete (409 when properties still reference it)
// ---------------------------------------------------------------------------
export function DeleteDestinationDialog({
  display,
  onClose,
  onDeleted,
  onViewProperties,
}: {
  display: string;
  onClose: () => void;
  onDeleted?: () => void;
  onViewProperties?: () => void;
}) {
  const qc = useQueryClient();
  const [blockedCount, setBlockedCount] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (force: boolean) => deleteDestination(display, force),
    onSuccess: () => {
      toast.success(`Destino “${display}” eliminado.`);
      invalidateDestinations(qc, display);
      onDeleted?.();
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.kind === "conflict") {
        const count = (err.body as { properties_count?: number })
          ?.properties_count;
        setBlockedCount(typeof count === "number" ? count : 0);
        setLocalError(err.message);
        return;
      }
      setLocalError(
        err instanceof Error ? err.message : "No se pudo eliminar el destino."
      );
    },
  });

  // Second step: the operator insisted, so a written confirmation is required
  // because forcing leaves properties pointing at a non-existent destination.
  if (blockedCount !== null) {
    return (
      <ConfirmDialog
        title="Eliminar de todas formas"
        description={
          <>
            {blockedCount} propiedad(es) referencian “{display}”. Forzar el
            borrado las deja apuntando a un destino inexistente. Escribe el
            display para confirmar.
          </>
        }
        confirmLabel="Eliminar de todas formas"
        destructive
        pending={mutation.isPending}
        onConfirm={() => {
          if (typed.trim() !== display) {
            setLocalError("El texto no coincide con el display del destino.");
            return;
          }
          setLocalError(null);
          mutation.mutate(true);
        }}
        onClose={onClose}
      >
        <div className="space-y-2">
          {onViewProperties && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onViewProperties();
                onClose();
              }}
            >
              Ver propiedades
            </Button>
          )}
          <Field label="Confirma el display" htmlFor="confirm-display">
            <Input
              id="confirm-display"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={display}
            />
          </Field>
          <FieldError message={localError} />
        </div>
      </ConfirmDialog>
    );
  }

  return (
    <ConfirmDialog
      title="Eliminar destino"
      description={`Se eliminará “${display}” del buscador de destinos.`}
      confirmLabel="Eliminar"
      destructive
      pending={mutation.isPending}
      onConfirm={() => {
        setLocalError(null);
        mutation.mutate(false);
      }}
      onClose={onClose}
    >
      <FieldError message={localError} />
    </ConfirmDialog>
  );
}
