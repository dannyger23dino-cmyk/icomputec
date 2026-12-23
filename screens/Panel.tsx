import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  ClipboardList,
  Loader2,
  Package,
  Plus,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { estadoInfo, estaAtrasada, ESTADOS_CERRADOS, listarOrdenes, verFecha, type OrdenLista } from "@/lib/db";
import { NOMBRE_ROL, type Perfil } from "@/lib/auth";
import { cn } from "@/lib/utils";

type VistaId =
  | "panel"
  | "guias"
  | "tablero"
  | "garantias"
  | "inventario"
  | "ventas"
  | "indicadores";

const MODULOS: { icon: typeof ClipboardList; titulo: string; texto: string; vista?: VistaId }[] = [
  {
    icon: ClipboardList,
    titulo: "Seguimiento de trabajos",
    texto: "Tablero por estados, fecha de compromiso con alertas, QR por equipo, garantías e historial.",
    vista: "tablero",
  },
  {
    icon: ShieldCheck,
    titulo: "Garantías",
    texto: "Se abren al entregar una guía y avisan antes de vencer.",
    vista: "garantias",
  },
  {
    icon: Package,
    titulo: "Inventario",
    texto: "Stock con mínimo, proveedores, consumo automático en reparaciones y productos sin rotación.",
    vista: "inventario",
  },
  {
    icon: Receipt,
    titulo: "Ventas y caja",
    texto: "Cotizaciones con opciones, lista de precios por servicio, cierre diario y cuentas por cobrar.",
    vista: "ventas",
  },
];

export default function Panel({
  perfil,
  onIrA,
}: {
  perfil: Perfil;
  onIrA: (vista: VistaId) => void;
}) {
  const [ordenes, setOrdenes] = useState<OrdenLista[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listarOrdenes()
      .then(setOrdenes)
      .catch((e: Error) => setError(e.message));
  }, []);

  const abiertas = (ordenes ?? []).filter((o) => !ESTADOS_CERRADOS.includes(o.estado));
  const atrasadas = abiertas.filter((o) => estaAtrasada(o));
  const listas = abiertas.filter((o) => o.estado === "listo");
  const entregadasMes = (ordenes ?? []).filter((o) => {
    if (o.estado !== "entregado" || !o.fecha_entrega) return false;
    const f = new Date(o.fecha_entrega);
    const hoy = new Date();
    return f.getMonth() === hoy.getMonth() && f.getFullYear() === hoy.getFullYear();
  });

  const kpis = [
    { etiqueta: "Equipos en taller", valor: abiertas.length, detalle: "Guías sin cerrar", icon: ClipboardList },
    { etiqueta: "Listos para entrega", valor: listas.length, detalle: "Esperando al cliente", icon: Check },
    { etiqueta: "Atrasadas", valor: atrasadas.length, detalle: "Pasaron la fecha de compromiso", icon: CalendarClock },
    { etiqueta: "Entregadas este mes", valor: entregadasMes.length, detalle: "Guías cerradas", icon: ArrowRight },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Hola, {perfil.nombre_completo.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {NOMBRE_ROL[perfil.rol]} · resumen del taller de hoy.
          </p>
        </div>
        <Button onClick={() => onIrA("guias")}>
          <Plus className="size-4" /> Ir a guías de servicio
        </Button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {!ordenes && !error && (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Leyendo las guías…
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.etiqueta} className="gap-3 py-5">
            <CardContent className="space-y-1">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {kpi.etiqueta}
                </p>
                <kpi.icon className="size-3.5 text-muted-foreground" />
              </div>
              <p
                className={cn(
                  "text-3xl font-semibold tabular-nums",
                  kpi.etiqueta === "Atrasadas" && kpi.valor > 0 && "text-destructive",
                )}
              >
                {ordenes ? kpi.valor : "—"}
              </p>
              <p className="text-xs text-muted-foreground">{kpi.detalle}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex items-start justify-between gap-3 px-6">
          <div className="space-y-1">
            <CardTitle className="text-base">Últimas guías</CardTitle>
            <CardDescription>Los cinco ingresos más recientes del taller.</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => onIrA("guias")}>
            Ver todas <ArrowRight className="size-3.5" />
          </Button>
        </div>
        <CardContent>
          {ordenes && ordenes.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Todavía no hay guías registradas.
            </p>
          )}
          <ul className="divide-y">
            {(ordenes ?? []).slice(0, 5).map((o) => {
              const est = estadoInfo(o.estado);
              return (
                <li key={o.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {o.equipos?.clientes?.nombre ?? "Sin cliente"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {o.numero} · {o.servicios?.nombre ?? "Sin servicio"} ·{" "}
                      {verFecha(o.fecha_ingreso)}
                    </p>
                  </div>
                  <Badge variant="outline" className={cn("shrink-0 font-medium", est.clase)}>
                    <span className={cn("mr-1.5 size-1.5 rounded-full", est.punto)} />
                    {est.etiqueta}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {MODULOS.map((m) => (
          <button
            key={m.titulo}
            onClick={() => m.vista && onIrA(m.vista)}
            className="rounded-xl border bg-card p-5 text-left transition-colors hover:bg-muted/50"
          >
            <div className="flex size-9 items-center justify-center rounded-lg bg-teal-600/10">
              <m.icon className="size-4 text-teal-700 dark:text-teal-400" />
            </div>
            <p className="mt-3 font-medium leading-tight">{m.titulo}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{m.texto}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
