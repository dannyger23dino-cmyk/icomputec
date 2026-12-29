import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  GripVertical,
  Loader2,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cambiarEstado, estadoInfo, estaAtrasada, listarOrdenes, verFecha, type EstadoOrden, type OrdenLista } from "@/lib/db";
import type { Perfil } from "@/lib/auth";
import { cn } from "@/lib/utils";

const COLUMNAS: EstadoOrden[] = [
  "recibido",
  "diagnostico",
  "esperando_aprobacion",
  "esperando_repuesto",
  "en_reparacion",
  "listo",
  "entregado",
];

export default function Tablero({
  perfil,
  onAbrirGuia,
}: {
  perfil: Perfil;
  onAbrirGuia: (id: string) => void;
}) {
  const [ordenes, setOrdenes] = useState<OrdenLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [soloMias, setSoloMias] = useState(perfil.rol === "tecnico");
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [columnaActiva, setColumnaActiva] = useState<EstadoOrden | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setOrdenes(await listarOrdenes());
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cargar el tablero.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(
    () => (soloMias ? ordenes.filter((o) => o.tecnico_id === perfil.id) : ordenes),
    [ordenes, soloMias, perfil.id],
  );

  const porColumna = useMemo(() => {
    const mapa = new Map<EstadoOrden, OrdenLista[]>();
    for (const c of COLUMNAS) mapa.set(c, []);
    for (const o of visibles) mapa.get(o.estado)?.push(o);
    return mapa;
  }, [visibles]);

  const atrasadas = visibles.filter((o) => estaAtrasada(o)).length;

  async function soltar(estado: EstadoOrden, id: string) {
    const orden = ordenes.find((o) => o.id === id);
    if (!orden || orden.estado === estado) return;

    const anterior = orden.estado;
    setOrdenes((lista) => lista.map((o) => (o.id === id ? { ...o, estado } : o)));
    setError(null);

    try {
      await cambiarEstado(id, estado, "");
    } catch (falla) {
      setOrdenes((lista) => lista.map((o) => (o.id === id ? { ...o, estado: anterior } : o)));
      setError(falla instanceof Error ? falla.message : "No se pudo mover la guía.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tablero del taller</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Arrastra una tarjeta a otra columna para cambiar el estado. El cambio queda en la línea
            de tiempo.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={soloMias ? "default" : "outline"}
            size="sm"
            onClick={() => setSoloMias((v) => !v)}
          >
            <UserRound className="size-3.5" /> Solo mis guías
          </Button>
          <Button variant="outline" size="sm" onClick={() => void cargar()} disabled={cargando}>
            <RefreshCw className={cn("size-3.5", cargando && "animate-spin")} /> Actualizar
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline" className="font-normal">
          {visibles.filter((o) => COLUMNAS.includes(o.estado) && o.estado !== "entregado").length} en taller
        </Badge>
        {atrasadas > 0 && (
          <Badge variant="outline" className="border-destructive/30 bg-destructive/10 font-medium text-destructive">
            <CalendarClock className="mr-1 size-3" /> {atrasadas} atrasada{atrasadas === 1 ? "" : "s"}
          </Badge>
        )}
        {arrastrando && (
          <span className="text-xs text-muted-foreground">Suelta la tarjeta en la columna destino</span>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {cargando ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Armando el tablero…
        </div>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-3 lg:mx-0 lg:px-0">
          <div className="flex min-w-max gap-3">
            {COLUMNAS.map((estado) => {
              const info = estadoInfo(estado);
              const lista = porColumna.get(estado) ?? [];
              const activa = columnaActiva === estado;
              return (
                <div
                  key={estado}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setColumnaActiva(estado);
                  }}
                  onDragLeave={() => setColumnaActiva(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setColumnaActiva(null);
                    const id = e.dataTransfer.getData("text/plain");
                    if (id) void soltar(estado, id);
                    setArrastrando(null);
                  }}
                  className={cn(
                    "flex w-[17rem] shrink-0 flex-col rounded-xl border bg-muted/40 transition-colors",
                    activa && "border-teal-500 bg-teal-500/5 ring-2 ring-teal-500/20",
                  )}
                >
                  <div className="flex items-center gap-2 border-b px-3 py-2.5">
                    <span className={cn("size-2 rounded-full", info.punto)} />
                    <p className="text-sm font-medium">{info.etiqueta}</p>
                    <span className="ml-auto rounded-full bg-background px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                      {lista.length}
                    </span>
                  </div>

                  <div className="flex-1 space-y-2 p-2">
                    {lista.length === 0 && (
                      <p className="rounded-lg border border-dashed px-2 py-6 text-center text-[11px] text-muted-foreground">
                        Sin equipos
                      </p>
                    )}
                    {lista.map((o) => {
                      const atrasada = estaAtrasada(o);
                      return (
                        <Card
                          key={o.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", o.id);
                            e.dataTransfer.effectAllowed = "move";
                            setArrastrando(o.id);
                          }}
                          onDragEnd={() => {
                            setArrastrando(null);
                            setColumnaActiva(null);
                          }}
                          onClick={() => onAbrirGuia(o.id)}
                          className={cn(
                            "cursor-pointer gap-0 py-0 shadow-sm transition hover:shadow-md",
                            arrastrando === o.id && "opacity-50",
                          )}
                        >
                          <div className="space-y-1.5 p-2.5">
                            <div className="flex items-start gap-1.5">
                              <GripVertical className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/60" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium">
                                  {o.equipos?.clientes?.nombre ?? "Sin cliente"}
                                </p>
                                <p className="truncate text-[10px] text-muted-foreground">
                                  {o.numero} · {o.equipos?.codigo}
                                </p>
                              </div>
                            </div>

                            <p className="truncate text-[11px] text-muted-foreground">
                              {[o.equipos?.marca, o.equipos?.modelo].filter(Boolean).join(" ") ||
                                o.servicios?.nombre ||
                                "Sin detalle"}
                            </p>

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="truncate text-[10px] text-muted-foreground">
                                {o.perfiles?.nombre_completo ?? "Sin técnico"}
                              </span>
                              {estado === "entregado" ? (
                                <span className="shrink-0 text-[10px] text-muted-foreground">
                                  Entregado: {verFecha(o.fecha_entrega)}
                                </span>
                              ) : o.fecha_compromiso ? (
                                <span
                                  className={cn(
                                    "shrink-0 text-[10px]",
                                    atrasada
                                      ? "font-semibold text-destructive"
                                      : "text-muted-foreground",
                                  )}
                                >
                                  {verFecha(o.fecha_compromiso)}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Las guías canceladas o no reparables no aparecen en el tablero: se ven desde “Guías de
        servicio”. Las entregadas quedan separadas y no cuentan como atrasadas.
      </p>
    </div>
  );
}
