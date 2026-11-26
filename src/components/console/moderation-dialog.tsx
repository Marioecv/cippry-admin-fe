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
import { Textarea } from "@/components/ui/textarea";
import { FkSelect } from "@/components/geo/fk-select";
import { Field } from "@/components/geo/section-ui";
import {
  ADMIN_STATUS_LABEL,
  AdminStatusBadge,
  ConfirmDialog,
  InlineNotice,
} from "@/components/console/console-ui";
import { moderateProperty } from "@/lib/console";
import { ADMIN_STATUSES, type AdminStatus } from "@/lib/types";

const STATUS_OPTIONS = ADMIN_STATUSES.map((s) => ({
  id: s,
  label: ADMIN_STATUS_LABEL[s],
}));

const EFFECT: Record<AdminStatus, string> = {
  approved: "La propiedad se mantiene visible en el buscador.",
  under_review:
    "La propiedad SE QUITA del buscador en la próxima sincronización.",
  hidden: "La propiedad SE QUITA del buscador en la próxima sincronización.",
};

export function ModerationDialog({
  propertyId,
  propertyTitle,
  currentStatus,
  currentNotes,
  onClose,
}: {
  propertyId: string;
  propertyTitle: string;
  currentStatus: AdminStatus;
  currentNotes: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AdminStatus>(currentStatus);
  const [notes, setNotes] = useState("");
  const [confirming, setConfirming] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      moderateProperty(propertyId, {
        admin_status: status,
        // Omitting admin_notes keeps the previous note.
        ...(notes.trim() ? { admin_notes: notes.trim() } : {}),
      }),
    onSuccess: (data) => {
      toast.success(
        `Estado actualizado a “${ADMIN_STATUS_LABEL[data.admin_status] ?? data.admin_status}”. La sincronización con el buscador es asíncrona (segundos).`
      );
      qc.invalidateQueries({ queryKey: ["properties"] });
      qc.invalidateQueries({ queryKey: ["property", propertyId] });
      setConfirming(false);
      onClose();
    },
    onError: (err) => {
      setConfirming(false);
      toast.error(
        err instanceof Error ? err.message : "No se pudo moderar la propiedad."
      );
    },
  });

  const removesFromSearch = status !== "approved";

  const submit = () => {
    if (removesFromSearch) {
      setConfirming(true);
      return;
    }
    mutation.mutate();
  };

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Moderar propiedad</DialogTitle>
            <DialogDescription>{propertyTitle}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              Estado actual: <AdminStatusBadge status={currentStatus} />
            </div>

            <Field label="Nuevo estado *">
              <FkSelect
                value={status}
                onChange={(v) => setStatus(v as AdminStatus)}
                options={STATUS_OPTIONS}
                placeholder="Selecciona estado"
              />
            </Field>

            <Field label="Nota de moderación" htmlFor="admin-notes">
              <Textarea
                id="admin-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  currentNotes
                    ? `Actual: ${currentNotes}`
                    : "Ej: Fotos no corresponden al inmueble"
                }
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Si dejas la nota vacía se conserva la anterior.
            </p>

            <InlineNotice tone={removesFromSearch ? "warning" : "info"}>
              {EFFECT[status]} La reindexación en Elasticsearch es asíncrona:
              tarda segundos, no es instantánea.
            </InlineNotice>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant={removesFromSearch ? "destructive" : "default"}
              disabled={mutation.isPending}
              onClick={submit}
            >
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {removesFromSearch ? "Quitar del buscador" : "Guardar estado"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {confirming && (
        <ConfirmDialog
          title={
            status === "hidden" ? "¿Ocultar propiedad?" : "¿Enviar a revisión?"
          }
          description={`“${propertyTitle}” dejará de aparecer en el buscador en la próxima sincronización (asíncrona).`}
          confirmLabel={status === "hidden" ? "Ocultar" : "Enviar a revisión"}
          destructive
          pending={mutation.isPending}
          onConfirm={() => mutation.mutate()}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
