import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { puedeVerCaja, type Perfil } from "@/lib/auth";
import {
  ESTADOS_CERRADOS,
  estadoInfo,
  estaAtrasada,
  listarOrdenes,
  tipoEquipo,
  verFecha,
  verFechaHora,
  type OrdenLista,
} from "@/lib/db";
import { cn } from "@/lib/utils";
import NuevaGuia from "@/screens/NuevaGuia";
import DetalleGuia from "@/screens/DetalleGuia";

type Filtro = "todas" | "taller" | "atrasadas" | "listas" | "entregadas";

const FILTROS: { id: Filtro; etiqueta: string }[] = [
  { id: "todas", etiqueta: "Todas" },
  { id: "taller", etiqueta: "En taller" },
  { id: "atrasadas", etiqueta: "Atrasadas" },
  { id: "listas", etiqueta: "Listas para entrega" },
  { id: "entregadas", etiqueta: "Entregadas" },
];

type Vista = { tipo: "lista" } | { tipo: "nueva" } | { tipo: "detalle"; id: string };

export default function Guias({
  perfil,
  ordenInicial,
  onLimpiarDestino,
  onAbrirEquipo,
}: {
  perfil: Perfil | null;
  ordenInicial?: string | null;
  onLimpiarDestino?: () => void;
  onAbrirEquipo?: (token: string) => void;
}) {
  const [vista, setVista] = useState<Vista>(
    ordenInicial ? { tipo: "detalle", id: ordenInicial } : { tipo: "lista" },
  );
  const [ordenes, setOrdenes] = useState<OrdenLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");

  useEffect(() => {
    if (ordenInicial) {
      setVista({ tipo: "detalle", id: ordenInicial });
      onLimpiarDestino?.();
    }
  }, [ordenInicial, onLimpiarDestino]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setOrdenes(await listarOrdenes());
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudieron cargar las guías.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (vista.tipo === "lista") void cargar();
  }, [vista.tipo, cargar]);

  const porFiltro = useMemo(() => {
    const enTaller = (o: OrdenLista) => !ESTADOS_CERRADOS.includes(o.estado);
    return {
      todas: ordenes,
      taller: ordenes.filter(enTaller),
      atrasadas: ordenes.filter((o) => estaAtrasada(o)),
      listas: ordenes.filter((o) => o.estado === "listo"),
      entregadas: ordenes.filter((o) => o.estado === "entregado"),
    } satisfies Record<Filtro, OrdenLista[]>;
  }, [ordenes]);

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const base = porFiltro[filtro];
    if (!texto) return base;
    return base.filter((o) => {
      const cli = o.equipos?.clientes;
      return [
        o.numero,
        cli?.nombre,
        cli?.numero_documento,
        o.equipos?.codigo,
        o.equipos?.marca,
        o.equipos?.modelo,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(texto));
    });
  }, [porFiltro, filtro, busqueda]);

  if (vista.tipo === "nueva") {
    return (
      <NuevaGuia
        onCancelar={() => setVista({ tipo: "lista" })}
        onCreada={(id) => setVista({ tipo: "detalle", id })}
      />
    );
  }

  if (vista.tipo === "detalle") {
    return (
      <DetalleGuia
        ordenId={vista.id}
        perfil={perfil}
        onVolver={() => setVista({ tipo: "lista" })}
        onAbrirEquipo={onAbrirEquipo}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Guías de servicio</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Entrada y salida de equipos. Cada guía guarda cliente, equipo, técnico y su línea de
            tiempo.
          </p>
        </div>
        <Button onClick={() => setVista({ tipo: "nueva" })}>
          <Plus className="size-4" /> Nueva guía
        </Button>
      </div>

      {cargando ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Cargando guías…
        </div>
      ) : error ? (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      ) : (
        <>
          <div className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="N.º de guía, cliente, DNI o código"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            <div className="-mx-1 flex flex-wrap gap-1.5 px-1">
              {FILTROS.map((f) => {
                const activo = filtro === f.id;
                const cuenta = porFiltro[f.id].length;
                return (
                  <button
                    key={f.id}
                    onClick={() => setFiltro(f.id)}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      activo
                        ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                        : "border-border text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {f.etiqueta}
                    <span className={cn("ml-1.5 tabular-nums", activo ? "opacity-70" : "opacity-60")}>
                      {cuenta}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {visibles.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                  <ClipboardList className="size-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium">
                    {ordenes.length === 0 ? "Todavía no hay guías" : "Ningún resultado con ese filtro"}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {ordenes.length === 0
                      ? "Registra la primera guía cuando ingrese un equipo al taller."
                      : "Cambia el filtro o borra la búsqueda."}
                  </p>
                </div>
                {ordenes.length === 0 && (
                  <Button onClick={() => setVista({ tipo: "nueva" })}>
                    <Plus className="size-4" /> Nueva guía
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Tabla (pantallas grandes) */}
              <Card className="hidden overflow-hidden py-0 lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-32">Guía</TableHead>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Equipo</TableHead>
                      <TableHead>Servicio</TableHead>
                      <TableHead>Compromiso</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibles.map((o) => {
                      const est = estadoInfo(o.estado);
                      const atrasada = estaAtrasada(o);
                      return (
                        <TableRow
                          key={o.id}
                          className="cursor-pointer"
                          onClick={() => setVista({ tipo: "detalle", id: o.id })}
                        >
                          <TableCell className="font-mono text-xs">{o.numero}</TableCell>
                          <TableCell>
                            <p className="font-medium">{o.equipos?.clientes?.nombre ?? "—"}</p>
                            <p className="text-xs text-muted-foreground">
                              {o.equipos?.clientes?.numero_documento ?? ""}
                            </p>
                          </TableCell>
                          <TableCell className="text-sm">
                            {tipoEquipo[o.equipos?.tipo ?? "otro"] ?? "—"}
                            <span className="block text-xs text-muted-foreground">
                              {[o.equipos?.marca, o.equipos?.modelo].filter(Boolean).join(" ") ||
                                o.equipos?.codigo}
                            </span>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {o.servicios?.nombre ?? "—"}
                          </TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                "text-sm",
                                atrasada ? "font-medium text-destructive" : "text-muted-foreground",
                              )}
                            >
                              {atrasada && <CalendarClock className="mr-1 inline size-3.5" />}
                              {verFecha(o.fecha_compromiso)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={cn("font-medium", est.clase)}>
                              <span className={cn("mr-1.5 size-1.5 rounded-full", est.punto)} />
                              {est.etiqueta}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <ChevronRight className="size-4 text-muted-foreground" />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>

              {/* Tarjetas (móvil) */}
              <div className="space-y-2 lg:hidden">
                {visibles.map((o) => {
                  const est = estadoInfo(o.estado);
                  const atrasada = estaAtrasada(o);
                  return (
                    <button
                      key={o.id}
                      onClick={() => setVista({ tipo: "detalle", id: o.id })}
                      className="w-full rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs text-muted-foreground">{o.numero}</p>
                          <p className="truncate text-sm font-medium">
                            {o.equipos?.clientes?.nombre ?? "Sin cliente"}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {tipoEquipo[o.equipos?.tipo ?? "otro"]} ·{" "}
                            {[o.equipos?.marca, o.equipos?.modelo].filter(Boolean).join(" ") ||
                              o.equipos?.codigo}
                          </p>
                        </div>
                        <Badge variant="outline" className={cn("shrink-0 font-medium", est.clase)}>
                          <span className={cn("mr-1.5 size-1.5 rounded-full", est.punto)} />
                          {est.etiqueta}
                        </Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                        <span>{verFechaHora(o.fecha_ingreso)}</span>
                        {o.fecha_compromiso && (
                          <span className={cn(atrasada && "font-medium text-destructive")}>
                            Compromiso: {verFecha(o.fecha_compromiso)}
                          </span>
                        )}
                        <span className="truncate">{o.servicios?.nombre}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {!puedeVerCaja(perfil?.rol) && ordenes.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Tu rol no muestra montos de caja. El precio del servicio sí aparece en el detalle.
            </p>
          )}
        </>
      )}
    </div>
  );
}
