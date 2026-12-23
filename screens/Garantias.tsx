import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarClock, ChevronRight, Loader2, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { diasHasta, listarGarantias, tipoEquipo, verFecha, type Garantia } from "@/lib/db";
import { cn } from "@/lib/utils";

const DIAS_AVISO = 15;

type Filtro = "todas" | "vigentes" | "por_vencer" | "vencidas";

export default function Garantias({
  onAbrirGuia,
  onAbrirEquipo,
}: {
  onAbrirGuia: (id: string) => void;
  onAbrirEquipo: (token: string) => void;
}) {
  const [garantias, setGarantias] = useState<Garantia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todas");

  useEffect(() => {
    listarGarantias()
      .then(setGarantias)
      .catch((e: Error) => setError(e.message))
      .finally(() => setCargando(false));
  }, []);

  const clasificadas = useMemo(() => {
    const conDias = garantias.map((g) => ({ ...g, dias: diasHasta(g.fecha_fin) ?? 0 }));
    return {
      lista: conDias,
      vigentes: conDias.filter((g) => g.estado_calculado === "vigente"),
      porVencer: conDias.filter(
        (g) => g.estado_calculado === "vigente" && g.dias >= 0 && g.dias <= DIAS_AVISO,
      ),
      vencidas: conDias.filter((g) => g.estado_calculado === "vencida"),
    };
  }, [garantias]);

  const visibles = useMemo(() => {
    if (filtro === "vigentes") return clasificadas.vigentes;
    if (filtro === "por_vencer") return clasificadas.porVencer;
    if (filtro === "vencidas") return clasificadas.vencidas;
    return clasificadas.lista;
  }, [filtro, clasificadas]);

  const resumen = [
    { id: "vigentes" as Filtro, etiqueta: "Vigentes", valor: clasificadas.vigentes.length },
    { id: "por_vencer" as Filtro, etiqueta: `Por vencer (${DIAS_AVISO} días)`, valor: clasificadas.porVencer.length },
    { id: "vencidas" as Filtro, etiqueta: "Vencidas", valor: clasificadas.vencidas.length },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Garantías</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          La garantía se abre sola al entregar una guía, con los días que se registraron en ella.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {cargando ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Leyendo garantías…
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {resumen.map((r) => (
              <button
                key={r.etiqueta}
                onClick={() => setFiltro(filtro === r.id ? "todas" : r.id)}
                className={cn(
                  "rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/40",
                  filtro === r.id && "ring-2 ring-teal-500/30",
                )}
              >
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {r.etiqueta}
                </p>
                <p
                  className={cn(
                    "mt-1 text-2xl font-semibold tabular-nums",
                    r.id === "por_vencer" && r.valor > 0 && "text-amber-600 dark:text-amber-400",
                  )}
                >
                  {r.valor}
                </p>
              </button>
            ))}
          </div>

          {visibles.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                  <ShieldCheck className="size-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium">No hay garantías en esta lista</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Aparecen cuando entregas una guía con días de garantía.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="hidden overflow-hidden py-0 lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Equipo</TableHead>
                      <TableHead>Guía</TableHead>
                      <TableHead>Inicio</TableHead>
                      <TableHead>Vence</TableHead>
                      <TableHead>Cobertura</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibles.map((g) => (
                      <TableRow
                        key={g.id}
                        className="cursor-pointer"
                        onClick={() => {
                          if (g.orden_id) onAbrirGuia(g.orden_id);
                          else if (g.qr_token) onAbrirEquipo(g.qr_token);
                        }}
                      >
                        <TableCell>
                          <p className="font-medium">{g.cliente ?? "—"}</p>
                          <p className="text-xs text-muted-foreground">{g.cliente_documento ?? ""}</p>
                        </TableCell>
                        <TableCell className="text-sm">
                          {g.equipo_codigo ?? "—"}
                          <span className="block text-xs text-muted-foreground">
                            {g.equipo_tipo ? (tipoEquipo[g.equipo_tipo] ?? g.equipo_tipo) : ""}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{g.guia ?? "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {verFecha(g.fecha_inicio)}
                        </TableCell>
                        <TableCell className="text-sm">{verFecha(g.fecha_fin)}</TableCell>
                        <TableCell className="max-w-[16rem] truncate text-xs text-muted-foreground">
                          {g.cobertura ?? "—"}
                        </TableCell>
                        <TableCell>
                          <EstadoGarantia estado={g.estado_calculado} dias={g.dias} />
                        </TableCell>
                        <TableCell>
                          <ChevronRight className="size-4 text-muted-foreground" />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              <div className="space-y-2 lg:hidden">
                {visibles.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => {
                      if (g.orden_id) onAbrirGuia(g.orden_id);
                      else if (g.qr_token) onAbrirEquipo(g.qr_token);
                    }}
                    className="w-full rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{g.cliente ?? "Sin cliente"}</p>
                        <p className="text-xs text-muted-foreground">
                          {g.equipo_codigo} · {g.guia}
                        </p>
                      </div>
                      <EstadoGarantia estado={g.estado_calculado} dias={g.dias} />
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      {verFecha(g.fecha_inicio)} → {verFecha(g.fecha_fin)}
                    </p>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function EstadoGarantia({ estado, dias }: { estado: Garantia["estado_calculado"]; dias: number }) {
  if (estado === "anulada") {
    return (
      <Badge variant="outline" className="border-neutral-400/40 bg-neutral-400/10 font-medium text-neutral-600">
        Anulada
      </Badge>
    );
  }
  if (estado === "vencida") {
    return (
      <Badge variant="outline" className="border-rose-500/30 bg-rose-500/10 font-medium text-rose-700 dark:text-rose-300">
        Vencida
      </Badge>
    );
  }
  if (dias <= DIAS_AVISO) {
    return (
      <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 font-medium text-amber-700 dark:text-amber-300">
        <CalendarClock className="mr-1 size-3" />
        {dias === 0 ? "Vence hoy" : `${dias} día${dias === 1 ? "" : "s"}`}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border-teal-500/30 bg-teal-500/10 font-medium text-teal-700 dark:text-teal-300">
      Vigente
    </Badge>
  );
}
