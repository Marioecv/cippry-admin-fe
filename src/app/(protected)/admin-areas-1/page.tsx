"use client";

import { useMemo, useState } from "react";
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
import { FkSelect } from "@/components/geo/fk-select";
import {
  AliasList,
  Coords,
  Field,
  FilterBar,
  MonoId,
  PageHeader,
  SearchInput,
  StateRow,
} from "@/components/geo/section-ui";
import {
  createAdminArea1,
  listAdminAreas1,
  qk,
  updateAdminArea1,
} from "@/lib/geo";
import { useCountryOptions } from "@/lib/hooks";
import { coordToInput, parseCoord, useDebounced } from "@/lib/form";
import type { AdminArea1 } from "@/lib/types";

export default function AdminAreas1Page() {
  const [countryId, setCountryId] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [editing, setEditing] = useState<AdminArea1 | null>(null);
  const [creating, setCreating] = useState(false);

  const countries = useCountryOptions();
  const countryName = useMemo(() => {
    const map = new Map<string, string>();
    (countries.data ?? []).forEach((c) => map.set(c.id, c.canonical_name));
    return map;
  }, [countries.data]);

  const query = useQuery({
    queryKey: qk.adminAreas1({ country_id: countryId, q: debouncedQ }),
    queryFn: () =>
      listAdminAreas1({ country_id: countryId || undefined, q: debouncedQ }),
  });
  const rows = query.data ?? [];

  return (
    <div>
      <PageHeader
        title="Admin Areas 1"
        description="Divisiones administrativas de primer nivel (estados/provincias)."
        onNew={() => setCreating(true)}
      />

      <FilterBar>
        <Field label="País" htmlFor="f-country">
          <FkSelect
            id="f-country"
            value={countryId}
            onChange={setCountryId}
            options={(countries.data ?? []).map((c) => ({
              id: c.id,
              label: c.canonical_name,
            }))}
            allowAll
            loading={countries.isLoading}
            placeholder="Todos los países"
          />
        </Field>
        <div className="sm:col-span-2 lg:col-span-2">
          <Field label="Búsqueda">
            <SearchInput value={q} onChange={setQ} placeholder="Nombre…" />
          </Field>
        </div>
      </FilterBar>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>País</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Nombre canónico</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Aliases</TableHead>
              <TableHead>Coordenadas</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={8}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <MonoId id={a.id} />
                </TableCell>
                <TableCell>
                  {countryName.get(a.country_id) ?? (
                    <MonoId id={a.country_id} />
                  )}
                </TableCell>
                <TableCell className="font-mono">{a.code ?? "—"}</TableCell>
                <TableCell className="font-medium">
                  {a.canonical_name}
                </TableCell>
                <TableCell>{a.area_type ?? "—"}</TableCell>
                <TableCell>
                  <AliasList aliases={a.aliases} />
                </TableCell>
                <TableCell>
                  <Coords lat={a.latitude} lng={a.longitude} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(a)}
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
        <AreaDialog
          mode="create"
          defaultCountryId={countryId}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <AreaDialog mode="edit" area={editing} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function AreaDialog({
  mode,
  area,
  defaultCountryId,
  onClose,
}: {
  mode: "create" | "edit";
  area?: AdminArea1;
  defaultCountryId?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const countries = useCountryOptions();
  const [country, setCountry] = useState(
    area?.country_id ?? defaultCountryId ?? ""
  );
  const [code, setCode] = useState(area?.code ?? "");
  const [name, setName] = useState(area?.canonical_name ?? "");
  const [areaType, setAreaType] = useState(area?.area_type ?? "");
  const [aliases, setAliases] = useState<string[]>(area?.aliases ?? []);
  const [lat, setLat] = useState(coordToInput(area?.latitude));
  const [lng, setLng] = useState(coordToInput(area?.longitude));

  const mutation = useMutation({
    mutationFn: async () => {
      const latN = parseCoord(lat);
      const lngN = parseCoord(lng);
      if (latN === undefined || lngN === undefined)
        throw new Error("Latitud/longitud inválidas.");
      if (!name.trim()) throw new Error("El nombre canónico es obligatorio.");

      if (mode === "create") {
        if (!country) throw new Error("Selecciona un país.");
        return createAdminArea1({
          country_id: country,
          code: code.trim() || null,
          canonical_name: name.trim(),
          area_type: areaType.trim() || null,
          aliases,
          latitude: latN,
          longitude: lngN,
        });
      }

      const body: Partial<AdminArea1> = {};
      if (code.trim() !== (area!.code ?? "")) body.code = code.trim() || null;
      if (name.trim() !== area!.canonical_name)
        body.canonical_name = name.trim();
      if (areaType.trim() !== (area!.area_type ?? ""))
        body.area_type = areaType.trim() || null;
      if (
        aliases.length !== area!.aliases.length ||
        aliases.some((v, i) => v !== area!.aliases[i])
      )
        body.aliases = aliases;
      if (latN !== area!.latitude) body.latitude = latN;
      if (lngN !== area!.longitude) body.longitude = lngN;
      if (Object.keys(body).length === 0) return area!;
      return updateAdminArea1(area!.id, body);
    },
    onSuccess: () => {
      toast.success(mode === "create" ? "Área creada." : "Área actualizada.");
      qc.invalidateQueries({ queryKey: ["admin-areas-1"] });
      onClose();
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Error al guardar."),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Nueva admin area 1" : "Editar admin area 1"}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          <div className="sm:col-span-2">
            <Field label="País *" htmlFor="country">
              <FkSelect
                id="country"
                value={country}
                onChange={setCountry}
                options={(countries.data ?? []).map((c) => ({
                  id: c.id,
                  label: c.canonical_name,
                }))}
                loading={countries.isLoading}
                disabled={mode === "edit"}
                placeholder="Selecciona país"
              />
            </Field>
          </div>
          <Field label="Código" htmlFor="code">
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Field label="Tipo de área" htmlFor="type">
            <Input
              id="type"
              value={areaType}
              onChange={(e) => setAreaType(e.target.value)}
              placeholder="state, province…"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Nombre canónico *" htmlFor="name">
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Aliases" htmlFor="aliases">
              <TagsInput id="aliases" value={aliases} onChange={setAliases} />
            </Field>
          </div>
          <Field label="Latitud" htmlFor="lat">
            <Input
              id="lat"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              inputMode="decimal"
            />
          </Field>
          <Field label="Longitud" htmlFor="lng">
            <Input
              id="lng"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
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
