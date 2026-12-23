import { useState } from "react";
import { AlertCircle, ClipboardCheck, Loader2, Lock, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { iniciarSesion } from "@/lib/auth";

export default function Login() {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await iniciarSesion(email, clave);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo iniciar sesión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-neutral-950 p-10 text-neutral-100 lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-teal-500 text-sm font-bold text-neutral-950">
            IC
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight">ICOMPUTEC</p>
            <p className="text-[11px] text-neutral-400">Servicio técnico informático</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            Cada equipo que entra al taller queda registrado.
          </h1>
          <ul className="space-y-4 text-sm text-neutral-300">
            {[
              { icon: ClipboardCheck, texto: "Guía de servicio con datos del cliente, del equipo y del técnico encargado." },
              { icon: Wrench, texto: "Diagnóstico, solución y repuestos quedan escritos en la misma guía." },
              { icon: Lock, texto: "Cada persona entra con su propio usuario; los permisos dependen del rol." },
            ].map((p) => (
              <li key={p.texto} className="flex gap-3">
                <p.icon className="mt-0.5 size-4 shrink-0 text-teal-400" />
                <span className="leading-relaxed">{p.texto}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[11px] text-neutral-500">
          Sistema de gestión · Proyecto de tesis · Ingeniería de Soporte TI
        </p>
      </div>

      <div className="flex items-center justify-center bg-muted/30 px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex size-9 items-center justify-center rounded-lg bg-teal-600 text-sm font-bold text-white">
              IC
            </div>
            <div>
              <p className="text-sm font-semibold">ICOMPUTEC</p>
              <p className="text-[11px] text-muted-foreground">Servicio técnico</p>
            </div>
          </div>

          <h2 className="text-xl font-semibold tracking-tight">Ingresar al sistema</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Usa el correo y la contraseña que te entregó el administrador.
          </p>

          <form onSubmit={entrar} className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Correo</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="nombre@icomputec.pe"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="clave">Contraseña</Label>
              <Input
                id="clave"
                type="password"
                autoComplete="current-password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span className="leading-snug">{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={enviando}>
              {enviando && <Loader2 className="size-4 animate-spin" />}
              {enviando ? "Verificando…" : "Entrar"}
            </Button>
          </form>

          <p className="mt-8 text-xs leading-relaxed text-muted-foreground">
            Si todavía no tienes usuario, pídeselo al administrador. Los usuarios se crean en
            Supabase, en Authentication → Users, y el rol se asigna en la tabla <code>perfiles</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
