import { useEffect, useState } from "react";
import { AlertCircle, Clock3, Loader2, Phone, ShieldCheck, UserRound, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  estadoInfo,
  obtenerSeguimientoPublicoQr,
  tipoEquipo,
  verFecha,
  verFechaHora,
  type SeguimientoPublicoQr,
} from "@/lib/db";
import { cn } from "@/lib/utils";

export default function SeguimientoPublico({ token }: { token: string }) {
  const [seguimiento, setSeguimiento] = useState<SeguimientoPublicoQr | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError(null);

    if (!token) {
      setError("El código QR no es válido.");
      setCargando(false);
      return () => {
        vigente = false;
      };
    }

    obtenerSeguimientoPublicoQr(token)
      .then((resultado) => {
        if (!vigente) return;
        if (!resultado) {
          setError("No se encontró información para este código QR.");
          return;
        }
        setSeguimiento(resultado);
      })
      .catch((falla: Error) => vigente && setError(falla.message))
      .finally(() => vigente && setCargando(false));

    return () => {
      vigente = false;
    };
  }, [token]);

  return (
    <div className="min-h-dvh bg-muted/30 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-teal-600 text-sm font-bold text-white">
            IC
          </div>
          <div>
            <p className="font-semibold tracking-tight">ICOMPUTEC</p>
            <p className="text-xs text-muted-foreground">Seguimiento de reparación</p>
          </div>
        </header>

        {cargando ? (
          <div className="flex items-center gap-2 rounded-lg border bg-background p-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Consultando el estado del equipo…
          </div>
        ) : error ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">No se pudo consultar el seguimiento</p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        ) : seguimiento ? (
          <>
            <Card>
              <CardHeader>
                <CardDescription>Equipo {seguimiento.equipo_codigo}</CardDescription>
                <CardTitle className="text-xl">
                  {tipoEquipo[seguimiento.equipo_tipo] ?? seguimiento.equipo_tipo}
                  {[seguimiento.equipo_marca, seguimiento.equipo_modelo]
                    .filter(Boolean)
                    .length > 0 &&
                    ` · ${[seguimiento.equipo_marca, seguimiento.equipo_modelo]
                      .filter(Boolean)
                      .join(" ")}`}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <section className="space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <UserRound className="size-4 text-muted-foreground" /> Datos del cliente
                  </h2>
                  <div className="grid gap-3 rounded-md border bg-muted/20 p-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Nombre</p>
                      <p className="font-medium">{seguimiento.cliente_nombre}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">
                        {seguimiento.cliente_tipo_documento}
                      </p>
                      <p className="font-medium">{seguimiento.cliente_numero_documento}</p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-muted-foreground">Teléfono</p>
                      {seguimiento.cliente_telefono ? (
                        <a
                          href={`tel:${seguimiento.cliente_telefono}`}
                          className="inline-flex items-center gap-1.5 font-medium text-teal-700 hover:underline dark:text-teal-400"
                        >
                          <Phone className="size-3.5" /> {seguimiento.cliente_telefono}
                        </a>
                      ) : (
                        <p className="font-medium">No registrado</p>
                      )}
                    </div>
                  </div>
                </section>

                {seguimiento.estado ? (
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 text-sm font-semibold">
                        <Wrench className="size-4 text-muted-foreground" /> Estado de la guía
                      </h2>
                      <Badge
                        variant="outline"
                        className={cn("font-medium", estadoInfo(seguimiento.estado).clase)}
                      >
                        <span
                          className={cn(
                            "mr-1.5 size-1.5 rounded-full",
                            estadoInfo(seguimiento.estado).punto,
                          )}
                        />
                        {estadoInfo(seguimiento.estado).etiqueta}
                      </Badge>
                    </div>

                    <div className="rounded-md border bg-muted/20 p-3 text-sm">
                      <p className="font-medium">
                        {seguimiento.guia_numero}
                        {seguimiento.servicio_nombre ? ` · ${seguimiento.servicio_nombre}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Ingreso: {verFecha(seguimiento.fecha_ingreso)}
                        {seguimiento.fecha_compromiso &&
                          ` · Fecha prevista: ${verFecha(seguimiento.fecha_compromiso)}`}
                      </p>
                    </div>

                    <ol className="space-y-0">
                      {seguimiento.historial.map((evento, indice) => {
                        const estado = estadoInfo(evento.estado);
                        return (
                          <li key={`${evento.fecha}-${indice}`} className="flex gap-3">
                            <div className="flex w-4 shrink-0 flex-col items-center">
                              <span
                                className={cn(
                                  "mt-1 size-2.5 rounded-full",
                                  estado.punto,
                                )}
                              />
                              {indice < seguimiento.historial.length - 1 && (
                                <span className="my-1 w-px flex-1 bg-border" />
                              )}
                            </div>
                            <div className="pb-4">
                              <p className="text-sm font-medium">{estado.etiqueta}</p>
                              <p className="text-xs text-muted-foreground">
                                <Clock3 className="mr-1 inline size-3" />
                                {verFechaHora(evento.fecha)}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>

                    {seguimiento.estado === "entregado" && seguimiento.fecha_entrega && (
                      <p className="text-xs text-muted-foreground">
                        Entregado el {verFechaHora(seguimiento.fecha_entrega)}.
                      </p>
                    )}
                  </section>
                ) : (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Aún no hay una guía de servicio asociada a este equipo.
                  </p>
                )}
              </CardContent>
            </Card>

            <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              Esta página muestra datos personales y el estado de la reparación a quien tenga el
              código QR. No incluye comentarios internos ni información de cobros.
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}
