"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TagsInput } from "@/components/ui/tags-input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AliasList,
  Coords,
  Field,
  MonoId,
  PageHeader,
  SearchInput,
  StateRow,
} from "@/components/geo/section-ui";
import { createCountry, listCountries, qk, updateCountry } from "@/lib/geo";
import { coordToInput, diffPatch, parseCoord, useDebounced } from "@/lib/form";
import type { Country } from "@/lib/types";

export default function CountriesPage() {
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [editing, setEditing] = useState<Country | null>(null);
  const [creating, setCreating] = useState(false);

  const query = useQuery({
    queryKey: qk.countries(debouncedQ),
    queryFn: () => listCountries(debouncedQ),
  });

  const rows = query.data ?? [];

  return (
    <div>
      <PageHeader
        title="Countries"
        description="Países soportados por la plataforma."
        onNew={() => setCreating(true)}
      />

      <div className="mb-4 max-w-sm">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Buscar por nombre o ISO…"
        />
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>ISO-2</TableHead>
              <TableHead>ISO-3</TableHead>
              <TableHead>Nombre canónico</TableHead>
              <TableHead>Aliases</TableHead>
              <TableHead>Coordenadas</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={7}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <MonoId id={c.id} />
                </TableCell>
                <TableCell className="font-mono">{c.iso_code_2}</TableCell>
                <TableCell className="font-mono">
                  {c.iso_code_3 ?? "—"}
                </TableCell>
                <TableCell className="font-medium">
                  {c.canonical_name}
                </TableCell>
                <TableCell>
                  <AliasList aliases={c.aliases} />
                </TableCell>
                <TableCell>
                  <Coords lat={c.latitude} lng={c.longitude} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(c)}
                    aria-label="Editar"
                  >
                    <Pencil />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {creating && (
        <CountryDialog mode="create" onClose={() => setCreating(false)} />
      )}
      {editing && (
        <CountryDialog
          mode="edit"
          country={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

interface FormState {
  iso_code_2: string;
  iso_code_3: string;
  canonical_name: string;
  aliases: string[];
  latitude: string;
  longitude: string;
}

function toForm(c?: Country): FormState {
  return {
    iso_code_2: c?.iso_code_2 ?? "",
    iso_code_3: c?.iso_code_3 ?? "",
    canonical_name: c?.canonical_name ?? "",
    aliases: c?.aliases ?? [],
    latitude: coordToInput(c?.latitude),
    longitude: coordToInput(c?.longitude),
  };
}

function CountryDialog({
  mode,
  country,
  onClose,
}: {
  mode: "create" | "edit";
  country?: Country;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(() => toForm(country));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const mutation = useMutation({
    mutationFn: async () => {
      const lat = parseCoord(form.latitude);
      const lng = parseCoord(form.longitude);
      if (lat === undefined || lng === undefined) {
        throw new Error("Latitud/longitud inválidas.");
      }
      if (!form.canonical_name.trim()) {
        throw new Error("El nombre canónico es obligatorio.");
      }

      if (mode === "create") {
        if (form.iso_code_2.trim().length !== 2) {
          throw new Error("iso_code_2 debe tener 2 letras.");
        }
        return createCountry({
          iso_code_2: form.iso_code_2.trim().toUpperCase(),
          iso_code_3: form.iso_code_3.trim()
            ? form.iso_code_3.trim().toUpperCase()
            : null,
          canonical_name: form.canonical_name.trim(),
          aliases: form.aliases,
          latitude: lat,
          longitude: lng,
        });
      }

      const original = toForm(country);
      const patch = diffPatch(
        {
          iso_code_2: original.iso_code_2,
          iso_code_3: original.iso_code_3,
          canonical_name: original.canonical_name,
          aliases: original.aliases,
          latitude: original.latitude,
          longitude: original.longitude,
        },
        {
          iso_code_2: form.iso_code_2.trim().toUpperCase(),
          iso_code_3: form.iso_code_3.trim().toUpperCase(),
          canonical_name: form.canonical_name.trim(),
          aliases: form.aliases,
          latitude: form.latitude,
          longitude: form.longitude,
        }
      );
      // Translate string coord fields back to numbers where changed.
      const body: Partial<Country> = {};
      if ("iso_code_2" in patch) body.iso_code_2 = patch.iso_code_2 as string;
      if ("iso_code_3" in patch)
        body.iso_code_3 = (patch.iso_code_3 as string) || null;
      if ("canonical_name" in patch)
        body.canonical_name = patch.canonical_name as string;
      if ("aliases" in patch) body.aliases = patch.aliases as string[];
      if ("latitude" in patch) body.latitude = lat;
      if ("longitude" in patch) body.longitude = lng;

      if (Object.keys(body).length === 0) return country!;
      return updateCountry(country!.id, body);
    },
    onSuccess: () => {
      toast.success(mode === "create" ? "País creado." : "País actualizado.");
      qc.invalidateQueries({ queryKey: ["countries"] });
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Error al guardar.");
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Nuevo país" : "Editar país"}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <Field label="ISO-2 *" htmlFor="iso2">
            <Input
              id="iso2"
              value={form.iso_code_2}
              maxLength={2}
              onChange={(e) => set("iso_code_2", e.target.value)}
              placeholder="MX"
            />
          </Field>
          <Field label="ISO-3" htmlFor="iso3">
            <Input
              id="iso3"
              value={form.iso_code_3}
              maxLength={3}
              onChange={(e) => set("iso_code_3", e.target.value)}
              placeholder="MEX"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Nombre canónico *" htmlFor="name">
              <Input
                id="name"
                value={form.canonical_name}
                onChange={(e) => set("canonical_name", e.target.value)}
                placeholder="México"
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Aliases" htmlFor="aliases">
              <TagsInput
                id="aliases"
                value={form.aliases}
                onChange={(v) => set("aliases", v)}
              />
            </Field>
          </div>
          <Field label="Latitud" htmlFor="lat">
            <Input
              id="lat"
              value={form.latitude}
              onChange={(e) => set("latitude", e.target.value)}
              placeholder="19.4326"
              inputMode="decimal"
            />
          </Field>
          <Field label="Longitud" htmlFor="lng">
            <Input
              id="lng"
              value={form.longitude}
              onChange={(e) => set("longitude", e.target.value)}
              placeholder="-99.1332"
              inputMode="decimal"
            />
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
