"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { performRegistration } from "@/lib/webauthn";

function EnrollForm() {
  const searchParams = useSearchParams();
  const [token, setToken] = useState(() => searchParams.get("token") ?? "");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleEnroll = async () => {
    if (!token.trim()) {
      setError("Introduce el token de enrolamiento.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await performRegistration(token.trim());
      setDone(true);
      toast.success("Autenticador registrado correctamente.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudo registrar el autenticador.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  };

  if (done) {
    return (
      <CardContent className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <p className="text-sm text-muted-foreground">
          Tu autenticador quedó registrado. Ya puedes iniciar sesión.
        </p>
        <Button asChild className="w-full">
          <Link href="/login">Ir a iniciar sesión</Link>
        </Button>
      </CardContent>
    );
  }

  return (
    <>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="token">Token de enrolamiento</Label>
          <Input
            id="token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Pega aquí tu enrollment_token"
            autoComplete="off"
          />
        </div>
        <Button
          className="w-full"
          size="lg"
          onClick={handleEnroll}
          disabled={pending}
        >
          {pending ? <Loader2 className="animate-spin" /> : <KeyRound />}
          Registrar este dispositivo
        </Button>
        {error && (
          <p className="text-center text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <p className="text-center text-xs text-muted-foreground">
          Debes usar Windows Hello / Touch ID de este equipo o una llave FIDO2.
          No se admiten passkeys sincronizables en la nube.
        </p>
      </CardContent>
      <CardFooter className="justify-center">
        <Link
          href="/login"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Volver a iniciar sesión
        </Link>
      </CardFooter>
    </>
  );
}

export default function EnrollPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Registrar autenticador</CardTitle>
          <CardDescription>
            Enrola tu primer autenticador con el token que te compartió un
            superuser (válido por 1 hora).
          </CardDescription>
        </CardHeader>
        <Suspense
          fallback={
            <CardContent className="flex justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </CardContent>
          }
        >
          <EnrollForm />
        </Suspense>
      </Card>
    </div>
  );
}
