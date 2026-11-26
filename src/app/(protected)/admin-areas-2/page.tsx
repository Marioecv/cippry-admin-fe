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
  createAdminArea2,
  listAdminAreas2,
  qk,
  updateAdminArea2,
} from "@/lib/geo";
import { useAdminArea1Options, useCountryOptions } from "@/lib/hooks";
import { coordToInput, parseCoord, useDebounced } from "@/lib/form";
import type { AdminArea2 } from "@/lib/types";

export default function AdminAreas2Page() {
  const [countryId, setCountryId] = useState("");
  const [area1Id, setArea1Id] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [editing, setEditing] = useState<AdminArea2 | null>(null);
  const [creating, setCreating] = useState(false);

  const countries = useCountryOptions();
  const areas1 = useAdminArea1Options(countryId || undefined);
  const area1Name = useMemo(() => {
    const map = new Map<string, string>();
    (areas1.data ?? []).forEach((a) => map.set(a.id, a.canonical_name));
    return map;
  }, [areas1.data]);

  const query = useQuery({
    queryKey: qk.adminAreas2({ admin_area_1_id: area1Id, q: debouncedQ }),
    queryFn: () =>
      listAdminAreas2({
        admin_area_1_id: area1Id || undefined,
        q: debouncedQ,
      }),
  });
  const rows = query.data ?? [];

  return (
    <div>
      <PageHeader
        title="Admin Areas 2"
        description="Divisiones administrativas de segundo nivel."
        onNew={() => setCreating(true)}
      />

      <FilterBar>
        <Field label="País">
          <FkSelect
            value={countryId}
            onChange={(v) => {
              setCountryId(v);
              setArea1Id("");
            }}
            options={(countries.data ?? []).map((c) => ({
              id: c.id,
              label: c.canonical_name,
            }))}
            allowAll
            loading={countries.isLoading}
            placeholder="Todos"
          />
        </Field>
        <Field label="Admin area 1">
          <FkSelect
            value={area1Id}
            onChange={setArea1Id}
            options={(areas1.data ?? []).map((a) => ({
              id: a.id,
              label: a.canonical_name,
            }))}
            allowAll
            disabled={!countryId}
            loading={areas1.isLoading}
            placeholder={countryId ? "Todas" : "Elige país"}
          />
        </Field>
        <div className="lg:col-span-2">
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
              <TableHead>Admin area 1</TableHead>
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
                  {area1Name.get(a.admin_area_1_id) ?? (
                    <MonoId id={a.admin_area_1_id} />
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
        <Area2Dialog
          mode="create"
          defaultCountryId={countryId}
          defaultArea1Id={area1Id}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <Area2Dialog
          mode="edit"
          area={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function Area2Dialog({
  mode,
  area,
  defaultCountryId,
  defaultArea1Id,
  onClose,
}: {
  mode: "create" | "edit";
  area?: AdminArea2;
  defaultCountryId?: string;
  defaultArea1Id?: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const countries = useCountryOptions();
  const [country, setCountry] = useState(defaultCountryId ?? "");
  const areas1 = useAdminArea1Options(country || undefined);
  const [area1, setArea1] = useState(area?.admin_area_1_id ?? defaultArea1Id ?? "");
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
        if (!area1) throw new Error("Selecciona un admin area 1.");
        return createAdminArea2({
          admin_area_1_id: area1,
          code: code.trim() || null,
          canonical_name: name.trim(),
          area_type: areaType.trim() || null,
          aliases,
          latitude: latN,
          longitude: lngN,
        });
      }

      const body: Partial<AdminArea2> = {};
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
      return updateAdminArea2(area!.id, body);
    },
    onSuccess: () => {
      toast.success(mode === "create" ? "Área creada." : "Área actualizada.");
      qc.invalidateQueries({ queryKey: ["admin-areas-2"] });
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
            {mode === "create" ? "Nueva admin area 2" : "Editar admin area 2"}
          </DialogTitle>
        </DialogHeader>
        <form
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          {mode === "create" && (
            <>
              <Field label="País *">
                <FkSelect
                  value={country}
                  onChange={(v) => {
                    setCountry(v);
                    setArea1("");
                  }}
                  options={(countries.data ?? []).map((c) => ({
                    id: c.id,
                    label: c.canonical_name,
                  }))}
                  loading={countries.isLoading}
                  placeholder="Selecciona país"
                />
              </Field>
              <Field label="Admin area 1 *">
                <FkSelect
                  value={area1}
                  onChange={setArea1}
                  options={(areas1.data ?? []).map((a) => ({
                    id: a.id,
                    label: a.canonical_name,
                  }))}
                  disabled={!country}
                  loading={areas1.isLoading}
                  placeholder={country ? "Selecciona" : "Elige país"}
                />
              </Field>
            </>
          )}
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
