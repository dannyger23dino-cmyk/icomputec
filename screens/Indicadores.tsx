import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Repeat, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { listarOrdenes, listarVentas, soles, verFecha, type OrdenLista, type VentaResumen } from "@/lib/db";

type Periodo = "mes" | "trimestre" | "anio";

const PERIODOS: { id: Periodo; etiqueta: string }[] = [
  { id: "mes", etiqueta: "Este mes" },
  { id: "trimestre", etiqueta: "Este trimestre" },
  { id: "anio", etiqueta: "Este año" },
];

function inicioPeriodo(periodo: Periodo) {
  const hoy = new Date();
  if (periodo === "trimestre") {
    return new Date(hoy.getFullYear(), Math.floor(hoy.getMonth() / 3) * 3, 1);
  }
  if (periodo === "anio") return new Date(hoy.getFullYear(), 0, 1);
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
}

const diaLocal = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(
    fecha.getDate(),
  ).padStart(2, "0")}`;

const diaDe = (iso: string) => diaLocal(new Date(iso));

function ultimosMeses(cantidad: number) {
  const hoy = new Date();
  return Array.from({ length: cantidad }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - (cantidad - 1 - i), 1);
    return {
      clave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      etiqueta: d.toLocaleDateString("es-PE", { month: "short" }).replace(".", ""),
      anio: d.getFullYear(),
    };
  });
}

export default function Indicadores() {
  const [ordenes, setOrdenes] = useState<OrdenLista[] | null>(null);
  const [ventas, setVentas] = useState<VentaResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>("mes");

  useEffect(() => {
    Promise.all([listarOrdenes(), listarVentas()])
      .then(([os, vs]) => {
        setOrdenes(os);
        setVentas(vs);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const desde = inicioPeriodo(periodo);

  const ventasPeriodo = useMemo(
    () => (ventas ?? []).filter((v) => v.estado !== "anulada" && new Date(v.fecha) >= desde),
    [ventas, desde],
  );

  const ordenesPeriodo = useMemo(
    () => (ordenes ?? []).filter((o) => new Date(o.fecha_ingreso) >= desde),
    [ordenes, desde],
  );

  const entregas = useMemo(() => {
    const conCompromiso = (ordenes ?? []).filter(
      (o) => o.estado === "entregado" && o.fecha_entrega && o.fecha_compromiso,
    );
    const enPeriodo = conCompromiso.filter((o) => new Date(o.fecha_entrega!) >= desde);
    const aTiempo = enPeriodo.filter((o) => diaDe(o.fecha_entrega!) <= o.fecha_compromiso!);
    return {
      total: enPeriodo.length,
      aTiempo: aTiempo.length,
      porcentaje: enPeriodo.length ? Math.round((aTiempo.length / enPeriodo.length) * 100) : null,
    };
  }, [ordenes, desde]);

  const servicios = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const o of ordenesPeriodo) {
      const nombre = o.servicios?.nombre ?? "Sin servicio";
      conteo.set(nombre, (conteo.get(nombre) ?? 0) + 1);
    }
    return [...conteo.entries()]
      .map(([nombre, cantidad]) => ({ nombre, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad)
      .slice(0, 5);
  }, [ordenesPeriodo]);

  const reincidentes = useMemo(() => {
    const porEquipo = new Map<string, { codigo: string; cliente: string; cantidad: number; ultima: string }>();
    for (const o of ordenes ?? []) {
      if (!o.equipos?.codigo) continue;
      const actual = porEquipo.get(o.equipos.codigo);
      if (actual) {
        actual.cantidad += 1;
        if (o.fecha_ingreso > actual.ultima) actual.ultima = o.fecha_ingreso;
      } else {
        porEquipo.set(o.equipos.codigo, {
          codigo: o.equipos.codigo,
          cliente: o.equipos.clientes?.nombre ?? "Sin cliente",
          cantidad: 1,
          ultima: o.fecha_ingreso,
        });
      }
    }
    return [...porEquipo.values()]
      .filter((e) => e.cantidad > 1)
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [ordenes]);

  const ingresos = ventasPeriodo.reduce((s, v) => s + Number(v.total), 0);
  const cobrado = ventasPeriodo.reduce((s, v) => s + Number(v.pagado), 0);
  const ticket = ventasPeriodo.length ? ingresos / ventasPeriodo.length : 0;

  const meses = useMemo(() => {
    const lista = ultimosMeses(12).map((m) => ({ ...m, total: 0 }));
    for (const v of ventas ?? []) {
      const clave = diaDe(v.fecha).slice(0, 7);
      const mes = lista.find((m) => m.clave === clave);
      if (mes) mes.total += Number(v.total);
    }
    return lista;
  }, [ventas]);
  const mayorIngreso = Math.max(...meses.map((m) => m.total), 1);

  const cargando = (!ordenes || !ventas) && !error;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Indicadores</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Se calcula solo con las guías y las ventas registradas, sin digitar cifras aparte.
          </p>
        </div>
        <div className="flex rounded-lg border p-0.5">
          {PERIODOS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPeriodo(p.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                periodo === p.id
                  ? "bg-teal-600 text-white"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {p.etiqueta}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {cargando && (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Calculando indicadores…
        </div>
      )}

      {!cargando && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { etiqueta: "Ingresos facturados", valor: soles(ingresos), detalle: "Suma de ventas del período" },
              { etiqueta: "Cobrado", valor: soles(cobrado), detalle: "Pagos recibidos del período" },
              { etiqueta: "Ventas registradas", valor: String(ventasPeriodo.length), detalle: "Boletas y guías cobradas" },
              { etiqueta: "Ticket promedio", valor: soles(ticket), detalle: "Ingreso por venta" },
            ].map((kpi) => (
              <Card key={kpi.etiqueta} className="gap-3 py-5">
                <CardContent className="space-y-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {kpi.etiqueta}
                  </p>
                  <p className="text-2xl font-semibold tabular-nums">{kpi.valor}</p>
                  <p className="text-xs text-muted-foreground">{kpi.detalle}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="size-4 text-teal-700 dark:text-teal-400" />
                Ingresos por mes
              </CardTitle>
              <CardDescription>Últimos doce meses, según la fecha de cada venta.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex h-56 items-end gap-1.5 sm:gap-3">
                {meses.map((m) => {
                  const alto = m.total > 0 ? Math.max(6, Math.round((m.total / mayorIngreso) * 140)) : 2;
                  const actual = m.clave === diaLocal(new Date()).slice(0, 7);
                  return (
                    <div key={m.clave} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                      <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                        {m.total >= 1000 ? `${(m.total / 1000).toFixed(1)}k` : Math.round(m.total)}
                      </span>
                      <div
                        className={cn(
                          "w-full rounded-t",
                          actual ? "bg-teal-600" : m.total > 0 ? "bg-teal-600/40" : "bg-muted",
                        )}
                        style={{ height: `${alto}px` }}
                        title={`${m.etiqueta}: ${soles(m.total)}`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 flex gap-1.5 sm:gap-3">
                {meses.map((m) => {
                  const actual = m.clave === diaLocal(new Date()).slice(0, 7);
                  return (
                    <span
                      key={m.clave}
                      className={cn(
                        "min-w-0 flex-1 truncate text-center text-[10px]",
                        actual ? "font-semibold text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {m.etiqueta}
                    </span>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Cifras en soles. La barra oscura es el mes en curso.
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Servicios más solicitados</CardTitle>
                <CardDescription>Guías ingresadas en el período.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {servicios.length === 0 && (
                  <p className="py-4 text-sm text-muted-foreground">
                    No hay guías registradas en este período.
                  </p>
                )}
                {servicios.map((s) => {
                  const tope = servicios[0].cantidad;
                  return (
                    <div key={s.nombre} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate">{s.nombre}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {s.cantidad} {s.cantidad === 1 ? "guía" : "guías"}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted">
                        <div
                          className="h-1.5 rounded-full bg-teal-600"
                          style={{ width: `${Math.round((s.cantidad / tope) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Cumplimiento de entregas</CardTitle>
                <CardDescription>Equipos entregados en o antes de la fecha prometida.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-semibold tabular-nums">
                    {entregas.porcentaje === null ? "—" : `${entregas.porcentaje}%`}
                  </span>
                  <span className="text-sm text-muted-foreground">a tiempo</span>
                </div>
                <div className="h-2 rounded-full bg-muted">
                  <div
                    className={cn(
                      "h-2 rounded-full",
                      entregas.porcentaje === null || entregas.porcentaje >= 80
                        ? "bg-teal-600"
                        : entregas.porcentaje >= 50
                          ? "bg-amber-500"
                          : "bg-rose-500",
                    )}
                    style={{ width: `${entregas.porcentaje ?? 0}%` }}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {entregas.total === 0
                    ? "Todavía no hay equipos entregados en este período."
                    : `${entregas.aTiempo} de ${entregas.total} entregas dentro del plazo.`}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Repeat className="size-4 text-teal-700 dark:text-teal-400" />
                Equipos que vuelven
              </CardTitle>
              <CardDescription>
                Equipos con más de una guía registrada. Más de una visita puede indicar una reparación
                que no quedó bien.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {reincidentes.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  Ningún equipo volvió más de una vez.
                </p>
              ) : (
                <ul className="divide-y">
                  {reincidentes.map((e) => (
                    <li key={e.codigo} className="flex items-center gap-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{e.codigo}</p>
                        <p className="truncate text-xs text-muted-foreground">{e.cliente}</p>
                      </div>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {e.cantidad} guías
                      </span>
                      <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                        última: {verFecha(e.ultima)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}