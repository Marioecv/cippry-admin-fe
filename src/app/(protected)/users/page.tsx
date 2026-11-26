"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Eye, UserX, X } from "lucide-react";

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
  MonoId,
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
import { ck, listServiceUsers } from "@/lib/console";
import { useCapabilityOptions } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { useDebounced } from "@/lib/form";
import {
  USER_SORT_FIELDS,
  USER_TYPES,
  type SortOrder,
  type UserSortField,
} from "@/lib/types";

const USER_TYPE_OPTIONS = USER_TYPES.map((t) => ({ id: t, label: t }));

const BOOL_OPTIONS = [
  { id: "true", label: "Sí" },
  { id: "false", label: "No" },
];

const SORT_LABEL: Record<UserSortField, string> = {
  created_at: "Creación",
  last_login: "Último acceso",
  name: "Nombre",
  email: "Email",
  rating: "Rating",
  number_of_reviews: "N° reseñas",
};

const SORT_OPTIONS = USER_SORT_FIELDS.map((s) => ({
  id: s,
  label: SORT_LABEL[s],
}));

const ORDER_OPTIONS = [
  { id: "desc", label: "Descendente" },
  { id: "asc", label: "Ascendente" },
];

export default function UsersPage() {
  return (
    <Suspense fallback={null}>
      <UsersSection />
    </Suspense>
  );
}

function UsersSection() {
  const searchParams = useSearchParams();
  const { isReady, isSuperuser } = useAuth();

  const [q, setQ] = useState("");
  const debouncedQ = useDebounced(q);
  const [userType, setUserType] = useState("");
  // Presets del nav: /users?is_host=true (Anfitriones) y
  // /users?capability=COHOST (Coanfitriones) precargan estos filtros.
  const [isHost, setIsHost] = useState(searchParams.get("is_host") ?? "");
  const [capability, setCapability] = useState(
    searchParams.get("capability") ?? ""
  );

  const [isActive, setIsActive] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [govIdVerified, setGovIdVerified] = useState("");
  const [sortBy, setSortBy] = useState<UserSortField>("created_at");
  const [order, setOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Mismo pathname con distinto query no remonta la página: re-sincronizar
  // los presets durante el render cuando cambian los search params (clicks
  // seguidos del nav Anfitriones/Coanfitriones/Usuarios).
  const searchKey = searchParams.toString();
  const [prevSearchKey, setPrevSearchKey] = useState(searchKey);
  if (prevSearchKey !== searchKey) {
    setPrevSearchKey(searchKey);
    setIsHost(searchParams.get("is_host") ?? "");
    setCapability(searchParams.get("capability") ?? "");
    setPage(1);
  }

  const capabilities = useCapabilityOptions(isSuperuser);

  const filters = useMemo(
    () => ({
      q: debouncedQ || undefined,
      user_type: userType || undefined,
      is_host: isHost || undefined,
      capability: capability || undefined,
      is_active: isActive || undefined,
      verified_email: verifiedEmail || undefined,
      verified_phone: verifiedPhone || undefined,
      gov_id_verified: govIdVerified || undefined,
      sort_by: sortBy,
      order,
      page,
      page_size: pageSize,
    }),
    [
      debouncedQ,
      userType,
      isHost,
      capability,
      isActive,
      verifiedEmail,
      verifiedPhone,
      govIdVerified,
      sortBy,
      order,
      page,
      pageSize,
    ]
  );

  // Any filter/sort change must go back to the first page: every setter
  // below is wrapped so the page resets in the same event handler.
  const resetPage = () => setPage(1);

  const query = useQuery({
    queryKey: ck.serviceUsers(filters),
    queryFn: () => listServiceUsers(filters),
    enabled: isSuperuser,
  });

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  const activeFilters = Boolean(
    debouncedQ ||
      userType ||
      isHost ||
      capability ||
      isActive ||
      verifiedEmail ||
      verifiedPhone ||
      govIdVerified
  );

  const clearFilters = () => {
    setQ("");
    setUserType("");
    setIsHost("");
    setCapability("");
    setIsActive("");
    setVerifiedEmail("");
    setVerifiedPhone("");
    setGovIdVerified("");
    resetPage();
  };

  if (isReady && !isSuperuser) {
    return (
      <div>
        <PageHeader
          title="Usuarios"
          description="Usuarios del servicio (huéspedes y anfitriones)."
        />
        <ForbiddenPanel />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Usuarios"
        description="Revisa y corrige cuentas de huéspedes y anfitriones, y suspende accesos."
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button
          variant={isActive === "false" ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setIsActive(isActive === "false" ? "" : "false");
            resetPage();
          }}
        >
          <UserX />
          Suspendidos
        </Button>
        {activeFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X />
            Limpiar filtros
          </Button>
        )}
      </div>

      <FilterBar>
        <div className="sm:col-span-2">
          <Field label="Búsqueda">
            <SearchInput
              value={q}
              onChange={(v) => {
                setQ(v);
                resetPage();
              }}
              placeholder="Nombre, apellido, email, teléfono o UUID…"
            />
          </Field>
        </div>
        <Field label="Tipo de usuario">
          <FkSelect
            value={userType}
            onChange={(v) => {
              setUserType(v);
              resetPage();
            }}
            options={USER_TYPE_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Es anfitrión">
          <FkSelect
            value={isHost}
            onChange={(v) => {
              setIsHost(v);
              resetPage();
            }}
            options={BOOL_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Capability">
          <FkSelect
            value={capability}
            onChange={(v) => {
              setCapability(v);
              resetPage();
            }}
            options={(capabilities.data ?? []).map((c) => ({
              id: c.code,
              label: c.name,
            }))}
            allowAll
            loading={capabilities.isLoading}
            placeholder="Todas"
            valueLabel={capability || undefined}
          />
        </Field>
        <Field label="Cuenta activa">
          <FkSelect
            value={isActive}
            onChange={(v) => {
              setIsActive(v);
              resetPage();
            }}
            options={BOOL_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Email verificado">
          <FkSelect
            value={verifiedEmail}
            onChange={(v) => {
              setVerifiedEmail(v);
              resetPage();
            }}
            options={BOOL_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Teléfono verificado">
          <FkSelect
            value={verifiedPhone}
            onChange={(v) => {
              setVerifiedPhone(v);
              resetPage();
            }}
            options={BOOL_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Identidad verificada">
          <FkSelect
            value={govIdVerified}
            onChange={(v) => {
              setGovIdVerified(v);
              resetPage();
            }}
            options={BOOL_OPTIONS}
            allowAll
            placeholder="Todos"
          />
        </Field>
        <Field label="Ordenar por">
          <FkSelect
            value={sortBy}
            onChange={(v) => {
              setSortBy(v as UserSortField);
              resetPage();
            }}
            options={SORT_OPTIONS}
            placeholder="Creación"
          />
        </Field>
        <Field label="Orden">
          <FkSelect
            value={order}
            onChange={(v) => {
              setOrder(v as SortOrder);
              resetPage();
            }}
            options={ORDER_OPTIONS}
            placeholder="Descendente"
          />
        </Field>
      </FilterBar>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuario</TableHead>
              <TableHead>Teléfono</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Verificaciones</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Props</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Último acceso</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={9}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="max-w-[16rem]">
                  <Link
                    href={`/users/${u.id}`}
                    className="block truncate font-medium hover:underline"
                    title={u.name}
                  >
                    {u.name}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {u.email}
                  </p>
                  <MonoId id={u.id} />
                </TableCell>
                <TableCell className="text-sm">
                  {u.phone ?? <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="secondary">{u.user_type ?? "—"}</Badge>
                    {u.is_host && <Badge variant="muted">host</Badge>}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span title="Email verificado">
                      <BoolCell value={u.verified_email} /> email
                    </span>
                    <span title="Teléfono verificado">
                      <BoolCell value={u.verified_phone} /> tel
                    </span>
                    <span title="Identidad verificada">
                      <BoolCell value={u.gov_id_verified} /> ID
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  {u.rating != null ? (
                    <span className="text-sm">
                      {u.rating.toFixed(1)} ({u.number_of_reviews ?? 0})
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>{u.properties_count}</TableCell>
                <TableCell>
                  {u.is_active ? (
                    <Badge variant="success">activo</Badge>
                  ) : (
                    <div>
                      <Badge variant="destructive">suspendido</Badge>
                      {u.suspension_reason && (
                        <p
                          className="mt-1 max-w-[12rem] truncate text-xs text-muted-foreground"
                          title={u.suspension_reason}
                        >
                          {u.suspension_reason}
                        </p>
                      )}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <DateText value={u.last_login} />
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="ghost" size="icon">
                    <Link href={`/users/${u.id}`} aria-label="Ver ficha">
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
