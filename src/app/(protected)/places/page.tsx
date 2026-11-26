"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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
import { createPlace, listPlaces, qk, updatePlace } from "@/lib/geo";
import {
  useAdminArea1Options,
  useAdminArea2Options,
  useCountryOptions,
} from "@/lib/hooks";
import { coordToInput, parseCoord, useDebounced } from "@/lib/form";
import { PLACE_TYPES, type Place, type PlaceType } from "@/lib/types";

const PLACE_TYPE_OPTIONS = PLACE_TYPES.map((t) => ({ id: t, label: t }));

export default function PlacesPage() {
  const [countryId, setCountryId] = useState("");
  const [area1Id, setArea1Id] = useState("");
  const [area2Id, setArea2Id] = useState("");
  const [placeType, setPlaceType] = useState("");
  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [editing, setEditing] = useState<Place | null>(null);
  const [creating, setCreating] = useState(false);

  const countries = useCountryOptions();
  const areas1 = useAdminArea1Options(countryId || undefined);
  const areas2 = useAdminArea2Options(area1Id || undefined);

  const query = useQuery({
    queryKey: qk.places({
      country_id: countryId,
      admin_area_1_id: area1Id,
      admin_area_2_id: area2Id,
      place_type: placeType,
      q: debouncedQ,
    }),
    queryFn: () =>
      listPlaces({
        country_id: countryId || undefined,
        admin_area_1_id: area1Id || undefined,
        admin_area_2_id: area2Id || undefined,
        place_type: placeType || undefined,
        q: debouncedQ,
      }),
  });
  const rows = query.data ?? [];

  return (
    <div>
      <PageHeader
        title="Places"
        description="Localidades: ciudades, pueblos, barrios, sectores…"
        onNew={() => setCreating(true)}
      />

      <FilterBar>
        <Field label="País">
          <FkSelect
            value={countryId}
            onChange={(v) => {
              setCountryId(v);
              setArea1Id("");
              setArea2Id("");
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
            onChange={(v) => {
              setArea1Id(v);
              setArea2Id("");
            }}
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
        <Field label="Admin area 2">
          <FkSelect
            value={area2Id}
            onChange={setArea2Id}
            options={(areas2.data ?? []).map((a) => ({
              id: a.id,
              label: a.canonical_name,
            }))}
            allowAll
            disabled={!area1Id}
            loading={areas2.isLoading}
            placeholder={area1Id ? "Todas" : "Elige área 1"}
          />
        </Field>
        <Field label="Tipo de lugar">
          <FkSelect
            value={placeType}
            onChange={setPlaceType}
            options={PLACE_TYPE_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <div className="lg:col-span-4">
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
              colSpan={7}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell>
                  <MonoId id={p.id} />
                </TableCell>
                <TableCell className="font-mono">{p.code ?? "—"}</TableCell>
                <TableCell className="font-medium">
                  {p.canonical_name}
                </TableCell>
                <TableCell>
                  {p.place_type ? (
                    <Badge variant="secondary">{p.place_type}</Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  <AliasList aliases={p.aliases} />
                </TableCell>
                <TableCell>
                  <Coords lat={p.latitude} lng={p.longitude} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(p)}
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
        <PlaceDialog
          mode="create"
          defaults={{ countryId, area1Id, area2Id }}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <PlaceDialog
          mode="edit"
          place={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function PlaceDialog({
  mode,
  place,
  defaults,
  onClose,
}: {
  mode: "create" | "edit";
  place?: Place;
  defaults?: { countryId: string; area1Id: string; area2Id: string };
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const countries = useCountryOptions();
  const [country, setCountry] = useState(
    place?.country_id ?? defaults?.countryId ?? ""
  );
  const areas1 = useAdminArea1Options(country || undefined);
  const [area1, setArea1] = useState(
    place?.admin_area_1_id ?? defaults?.area1Id ?? ""
  );
  const areas2 = useAdminArea2Options(area1 || undefined);
  const [area2, setArea2] = useState(
    place?.admin_area_2_id ?? defaults?.area2Id ?? ""
  );
  const [code, setCode] = useState(place?.code ?? "");
  const [name, setName] = useState(place?.canonical_name ?? "");
  const [type, setType] = useState<string>(place?.place_type ?? "");
  const [aliases, setAliases] = useState<string[]>(place?.aliases ?? []);
  const [lat, setLat] = useState(coordToInput(place?.latitude));
  const [lng, setLng] = useState(coordToInput(place?.longitude));

  const mutation = useMutation({
    mutationFn: async () => {
      const latN = parseCoord(lat);
      const lngN = parseCoord(lng);
      if (latN === undefined || lngN === undefined)
        throw new Error("Latitud/longitud inválidas.");
      if (!name.trim()) throw new Error("El nombre canónico es obligatorio.");

      if (mode === "create") {
        if (!country) throw new Error("Selecciona un país.");
        return createPlace({
          country_id: country,
          admin_area_1_id: area1 || null,
          admin_area_2_id: area2 || null,
          code: code.trim() || null,
          canonical_name: name.trim(),
          place_type: (type || null) as PlaceType | null,
          aliases,
          latitude: latN,
          longitude: lngN,
        });
      }

      const body: Partial<Place> = {};
      if (code.trim() !== (place!.code ?? "")) body.code = code.trim() || null;
      if (name.trim() !== place!.canonical_name)
        body.canonical_name = name.trim();
      if (type !== (place!.place_type ?? ""))
        body.place_type = (type || null) as PlaceType | null;
      if (
        aliases.length !== place!.aliases.length ||
        aliases.some((v, i) => v !== place!.aliases[i])
      )
        body.aliases = aliases;
      if (latN !== place!.latitude) body.latitude = latN;
      if (lngN !== place!.longitude) body.longitude = lngN;
      if (Object.keys(body).length === 0) return place!;
      return updatePlace(place!.id, body);
    },
    onSuccess: () => {
      toast.success(mode === "create" ? "Lugar creado." : "Lugar actualizado.");
      qc.invalidateQueries({ queryKey: ["places"] });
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
            {mode === "create" ? "Nuevo lugar" : "Editar lugar"}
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
                    setArea2("");
                  }}
                  options={(countries.data ?? []).map((c) => ({
                    id: c.id,
                    label: c.canonical_name,
                  }))}
                  loading={countries.isLoading}
                  placeholder="Selecciona país"
                />
              </Field>
              <Field label="Admin area 1">
                <FkSelect
                  value={area1}
                  onChange={(v) => {
                    setArea1(v);
                    setArea2("");
                  }}
                  options={(areas1.data ?? []).map((a) => ({
                    id: a.id,
                    label: a.canonical_name,
                  }))}
                  allowAll
                  allLabel="(ninguna)"
                  disabled={!country}
                  loading={areas1.isLoading}
                  placeholder={country ? "Opcional" : "Elige país"}
                />
              </Field>
              <Field label="Admin area 2">
                <FkSelect
                  value={area2}
                  onChange={setArea2}
                  options={(areas2.data ?? []).map((a) => ({
                    id: a.id,
                    label: a.canonical_name,
                  }))}
                  allowAll
                  allLabel="(ninguna)"
                  disabled={!area1}
                  loading={areas2.isLoading}
                  placeholder={area1 ? "Opcional" : "Elige área 1"}
                />
              </Field>
            </>
          )}
          <Field label="Tipo de lugar">
            <FkSelect
              value={type}
              onChange={setType}
              options={PLACE_TYPE_OPTIONS}
              allowAll
              allLabel="(ninguno)"
              placeholder="Selecciona tipo"
            />
          </Field>
          <Field label="Código" htmlFor="code">
            <Input
              id="code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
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
