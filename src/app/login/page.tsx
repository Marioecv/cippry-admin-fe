"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Fingerprint, Loader2, ShieldCheck } from "lucide-react";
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
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isReady } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isReady && isAuthenticated) router.replace("/countries");
  }, [isReady, isAuthenticated, router]);

  const handleLogin = async () => {
    setPending(true);
    setError(null);
    try {
      await login();
      toast.success("Sesión iniciada.");
      router.replace("/countries");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudo iniciar sesión. Inténtalo de nuevo.";
      setError(message);
      toast.error(message);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-16">
      <Card className="w-full max-w-md">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">CIPPRY · Admin Geo</CardTitle>
          <CardDescription>
            Acceso restringido a ingenieros. Autenticación WebAuthn/FIDO2 (AAL3)
            con Windows Hello, Touch ID o llave de seguridad.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            className="w-full"
            size="lg"
            onClick={handleLogin}
            disabled={pending}
          >
            {pending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Fingerprint />
            )}
            Iniciar sesión con tu dispositivo
          </Button>
          {error && (
            <p className="text-center text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <p className="text-center text-xs text-muted-foreground">
            Tu navegador te pedirá elegir un passkey y verificar con
            biometría o PIN.
          </p>
        </CardContent>
        <CardFooter className="justify-center">
          <Link
            href="/enroll"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            ¿Tienes un token de enrolamiento? Registra tu autenticador
          </Link>
        </CardFooter>
      </Card>
    </div>
  );
}
