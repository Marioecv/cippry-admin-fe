"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Loader2, ShieldPlus } from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Field, MonoId, PageHeader, StateRow } from "@/components/geo/section-ui";
import { createAdmin, listAdmins, qk } from "@/lib/geo";
import { useAuth } from "@/lib/auth";
import { performRegistration } from "@/lib/webauthn";
import type { CreateAdminResponse, Role } from "@/lib/types";

export default function AdminsPage() {
  const router = useRouter();
  const { isReady, isSuperuser } = useAuth();
  const [creating, setCreating] = useState(false);
  const [addingAuth, setAddingAuth] = useState(false);

  useEffect(() => {
    if (isReady && !isSuperuser) router.replace("/countries");
  }, [isReady, isSuperuser, router]);

  const query = useQuery({
    queryKey: qk.admins,
    queryFn: listAdmins,
    enabled: isSuperuser,
  });
  const rows = query.data ?? [];

  const addOwnAuthenticator = async () => {
    setAddingAuth(true);
    try {
      await performRegistration();
      toast.success("Autenticador añadido a tu cuenta.");
      query.refetch();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo añadir el autenticador."
      );
    } finally {
      setAddingAuth(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Admins"
        description="Gestión de administradores y superusers."
        onNew={() => setCreating(true)}
        newLabel="Nuevo admin"
      />

      <div className="mb-4">
        <Button
          variant="outline"
          onClick={addOwnAuthenticator}
          disabled={addingAuth}
        >
          {addingAuth ? <Loader2 className="animate-spin" /> : <ShieldPlus />}
          Añadir un autenticador a mi cuenta
        </Button>
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Activo</TableHead>
              <TableHead>Último acceso</TableHead>
              <TableHead>Credenciales</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <StateRow
              colSpan={7}
              isLoading={query.isLoading}
              error={query.error}
              isEmpty={rows.length === 0}
            />
            {rows.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <MonoId id={u.id} />
                </TableCell>
                <TableCell className="font-medium">{u.email}</TableCell>
                <TableCell>{u.name}</TableCell>
                <TableCell>
                  <Badge
                    variant={u.role === "superuser" ? "default" : "secondary"}
                  >
                    {u.role}
                  </Badge>
                </TableCell>
                <TableCell>
                  {u.is_active ? (
                    <Badge variant="success">activo</Badge>
                  ) : (
                    <Badge variant="destructive">inactivo</Badge>
                  )}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {u.last_login
                    ? new Date(u.last_login).toLocaleString()
                    : "nunca"}
                </TableCell>
                <TableCell>{u.credentials?.length ?? 0}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {creating && <CreateAdminDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreateAdminDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("admin");
  const [result, setResult] = useState<CreateAdminResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!email.trim() || !name.trim())
        throw new Error("Email y nombre son obligatorios.");
      return createAdmin({ email: email.trim(), name: name.trim(), role });
    },
    onSuccess: (data) => {
      setResult(data);
      toast.success("Admin creado. Comparte el token de enrolamiento.");
      qc.invalidateQueries({ queryKey: qk.admins });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Error al crear."),
  });

  const copyToken = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.enrollment_token);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("No se pudo copiar al portapapeles.");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo admin</DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="space-y-4">
            <div className="rounded-md border bg-muted/40 p-3">
              <div className="mb-1 flex items-center gap-2 text-sm font-medium">
                <KeyRound className="h-4 w-4" />
                Token de enrolamiento (válido 1 h)
              </div>
              <p className="mb-2 text-xs text-muted-foreground">
                Compártelo con {result.email}. Lo usará en /enroll para
                registrar su primer autenticador.
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 overflow-x-auto rounded bg-background px-2 py-1.5 font-mono text-xs">
                  {result.enrollment_token}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={copyToken}
                >
                  {copied ? <Check /> : <Copy />}
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onClose}>Listo</Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            <Field label="Email *" htmlFor="email">
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="persona@cippry.com"
              />
            </Field>
            <Field label="Nombre *" htmlFor="name">
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Rol *">
              <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">admin</SelectItem>
                  <SelectItem value="superuser">superuser</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className="animate-spin" />}
                Crear
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
