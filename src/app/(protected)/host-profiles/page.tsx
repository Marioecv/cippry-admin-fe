"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Eye } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Field,
  FilterBar,
  PageHeader,
  SearchInput,
  StateRow,
} from "@/components/geo/section-ui";
import {
  BoolCell,
  DateText,
  ForbiddenPanel,
  Pagination,
} from "@/components/console/console-ui";
import {
  ck,
  listHostProfiles,
  type HostProfileFilters,
} from "@/lib/console";
import { useHostCategoryOptions } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import type { HostProfileSortField, SortOrder } from "@/lib/types";

const EXPERIENCED_OPTIONS = [
  { id: "true", label: "Experimentados" },
  { id: "false", label: "Sin experiencia" },
];

/** Sortable column header: clicking toggles asc/desc for its field. */
function SortHead({
  field,
  sortBy,
  order,
  onSort,
  children,
}: {
  field: HostProfileSortField;
  sortBy: HostProfileSortField;
  order: SortOrder;
  onSort: (field: HostProfileSortField) => void;
  children: React.ReactNode;
}) {
  return (
    <TableHead>
      <button
        type="button"
        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
        onClick={() => onSort(field)}
      >
        {children}
        {sortBy === field &&
          (order === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          ))}
      </button>
    </TableHead>
  );
}

export default function HostProfilesPage() {
  const { isReady, isSuperuser } = useAuth();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [hostCategory, setHostCategory] = useState("");
  const [experienced, setExperienced] = useState("");
  const [sortBy, setSortBy] = useState<HostProfileSortField>("created_at");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const categories = useHostCategoryOptions(isSuperuser);

  const filters: HostProfileFilters = {
    q: debouncedQ || undefined,
    host_category: hostCategory || undefined,
    is_experienced_host: experienced || undefined,
    sort_by: sortBy,
    order,
    page,
    page_size: pageSize,
  };
  const query = useQuery({
    queryKey: ck.hostProfiles(filters),
    queryFn: () => listHostProfiles(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const resetPage = () => setPage(1);

  const toggleSort = (field: HostProfileSortField) => {
    if (sortBy === field) {
      setOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setOrder("asc");
    }
    resetPage();
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Anfitriones"
          description="Perfiles de host (tabla host_profiles, 1:1 lazy con users)."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Anfitriones"
        description="Perfiles de host (tabla host_profiles, 1:1 lazy con users): solo lista usuarios que ya tienen fila. Nombre y email llegan read-only via JOIN."
      />

      <FilterBar>
        <div className="sm:col-span-2">
          <Field label="Búsqueda">
            <SearchInput
              value={q}
              onChange={(v) => {
                setQ(v);
                resetPage();
              }}
              placeholder="Nombre, email, nombre público o titular…"
            />
          </Field>
        </div>
        <Field label="Categoría host">
          <FkSelect
            value={hostCategory}
            onChange={(v) => {
              setHostCategory(v);
              resetPage();
            }}
            options={(categories.data ?? []).map((c) => ({
              id: c.code,
              label: c.name,
            }))}
            allowAll
            placeholder="Todas"
            loading={categories.isLoading}
          />
        </Field>
        <Field label="Experiencia">
          <FkSelect
            value={experienced}
            onChange={(v) => {
              setExperienced(v);
              resetPage();
            }}
            options={EXPERIENCED_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <SortHead
                field="public_name"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Nombre
              </SortHead>
              <TableHead>Email</TableHead>
              <SortHead
                field="host_category"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Categoría
              </SortHead>
              <TableHead>Experimentado</TableHead>
              <SortHead
                field="updated_at"
                sortBy={sortBy}
                order={order}
                onSort={toggleSort}
              >
                Actualizado
              </SortHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={6}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((p) => (
              <TableRow key={p.user_id}>
                <TableCell className="font-medium">
                  <Link
                    href={`/host-profiles/${p.user_id}`}
                    className="hover:underline"
                  >
                    {p.public_name || p.name}
                  </Link>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {p.email}
                </TableCell>
                <TableCell>
                  {p.host_category_name ? (
                    <Badge variant="secondary">{p.host_category_name}</Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <BoolCell value={p.is_experienced_host} />
                </TableCell>
                <TableCell>
                  <DateText value={p.updated_at} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="icon">
                    <Link
                      href={`/host-profiles/${p.user_id}`}
                      aria-label="Ver perfil"
                    >
                      <Eye />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Pagination
        page={query.data?.page ?? page}
        pageSize={query.data?.page_size ?? pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={(s) => {
          setPageSize(s);
          resetPage();
        }}
        isFetching={query.isFetching && !query.isLoading}
      />
    </div>
  );
}
