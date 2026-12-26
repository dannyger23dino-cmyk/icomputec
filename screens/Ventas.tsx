import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronRight,
  ClipboardList,
  FileText,
  Loader2,
  Plus,
  Receipt,
  Tags,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  cajaDelDia,
  cambiarEstadoCotizacion,
  estadoCotizacion,
  ESTADOS_COTIZACION,
  hoyISO,
  listarCotizaciones,
  listarCuentas,
  listarServicios,
  listarVentas,
  soles,
  verFecha,
  type CajaMetodo,
  type Cotizacion,
  type CuentaPorCobrar,
  type Servicio,
  type VentaResumen,
} from "@/lib/db";
import { cn } from "@/lib/utils";
import { navegar, useRuta, volver } from "@/lib/ruta";
import Caja from "@/screens/Caja";
import CobrarReparacion from "@/screens/CobrarReparacion";
import CotizacionForm from "@/screens/CotizacionForm";
import DetalleVenta from "@/screens/DetalleVenta";
import VentaForm from "@/screens/VentaForm";

type Tab = "ventas" | "cobrar" | "cotizaciones" | "porcobrar" | "caja" | "precios";

const TABS: { id: Tab; etiqueta: string; icon: typeof Receipt }[] = [
  { id: "ventas", etiqueta: "Ventas", icon: Receipt },
  { id: "cobrar", etiqueta: "Cobrar reparación", icon: ClipboardList },
  { id: "cotizaciones", etiqueta: "Cotizaciones", icon: FileText },
  { id: "porcobrar", etiqueta: "Por cobrar", icon: Wallet },
  { id: "caja", etiqueta: "Caja", icon: Wallet },
  { id: "precios", etiqueta: "Precios", icon: Tags },
];

const diaLocal = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
};

export default function Ventas() {
  const ruta = useRuta();
  const sub = ruta[1] ?? null;
  const [tab, setTab] = useState<Tab>("ventas");
  const [ventas, setVentas] = useState<VentaResumen[]>([]);
  const [cuentas, setCuentas] = useState<CuentaPorCobrar[]>([]);
  const [cotizaciones, setCotizaciones] = useState<Cotizacion[]>([]);
  const [caja, setCaja] = useState<CajaMetodo[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [v, c, cot, cajaHoy, srv] = await Promise.all([
        listarVentas(),
        listarCuentas(),
        listarCotizaciones(),
        cajaDelDia(hoyISO()),
        listarServicios(),
      ]);
      setVentas(v);
      setCuentas(c);
      setCotizaciones(cot);
      setCaja(cajaHoy);
      setServicios(srv);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cargar ventas y caja.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (!sub) void cargar();
  }, [sub, cargar]);

  const hoy = hoyISO();

  const cobradoHoy = useMemo(() => caja.reduce((s, m) => s + Number(m.total), 0), [caja]);
  const ventasHoy = useMemo(() => ventas.filter((v) => diaLocal(v.fecha) === hoy), [ventas, hoy]);
  const porCobrar = useMemo(() => cuentas.reduce((s, c) => s + Number(c.saldo), 0), [cuentas]);
  const vencidas = cuentas.filter((c) => c.vencida);

  if (sub === "nueva") {
    return (
      <VentaForm
        onCancelar={() => volver("#/ventas")}
        onCreada={(id) => {
          void cargar();
          navegar(`#/ventas/${encodeURIComponent(id)}`, true);
        }}
      />
    );
  }

  if (sub === "cotizacion") {
    return (
      <CotizacionForm
        onCancelar={() => volver("#/ventas")}
        onCreada={() => {
          void cargar();
          setTab("cotizaciones");
          volver("#/ventas");
        }}
      />
    );
  }

  if (sub) {
    return (
      <DetalleVenta
        ventaId={sub}
        onVolver={() => {
          void cargar();
          volver("#/ventas");
        }}
        onCambio={() => void cargar()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ventas y caja</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Todo lo que entra a caja pasa por aquí: la venta de mostrador y el cobro de una
            reparación.
          </p>
        </div>
        {tab === "ventas" && (
          <Button onClick={() => navegar("#/ventas/nueva")}>
            <Plus className="size-4" /> Nueva venta
          </Button>
        )}
        {tab === "cotizaciones" && (
          <Button onClick={() => navegar("#/ventas/cotizacion")}>
            <Plus className="size-4" /> Nueva cotización
          </Button>
        )}
      </div>

      <div className="flex gap-1 overflow-x-auto border-b pb-px">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-t-md border-b-2 px-3 py-2 text-sm transition-colors",
              tab === t.id
                ? "border-teal-600 font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className="size-4" />
            {t.etiqueta}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {cargando ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Leyendo la caja…
        </div>
      ) : (
        <>
          {tab === "ventas" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { etiqueta: "Cobrado hoy", valor: soles(cobradoHoy), detalle: "Todos los métodos" },
                  { etiqueta: "Ventas de hoy", valor: String(ventasHoy.length), detalle: "Mostrador y reparaciones" },
                  {
                    etiqueta: "Por cobrar",
                    valor: soles(porCobrar),
                    detalle: `${cuentas.length} venta(s) con saldo`,
                    alerta: vencidas.length > 0,
                  },
                  {
                    etiqueta: "Cuentas vencidas",
                    valor: String(vencidas.length),
                    detalle: "Pasaron su fecha de pago",
                    alerta: vencidas.length > 0,
                  },
                ].map((k) => (
                  <Card key={k.etiqueta} className="gap-3 py-5">
                    <CardContent className="space-y-1">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {k.etiqueta}
                      </p>
                      <p
                        className={cn(
                          "truncate text-2xl font-semibold tabular-nums",
                          k.alerta && "text-destructive",
                        )}
                      >
                        {k.valor}
                      </p>
                      <p className="text-xs text-muted-foreground">{k.detalle}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {ventas.length === 0 ? (
                <Card>
                  <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                    <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                      <Receipt className="size-5 text-muted-foreground" />
                    </div>
                    <div>
                      <p className="font-medium">Todavía no hay ventas</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Registra una venta de mostrador o cobra una reparación terminada.
                      </p>
                    </div>
                    <Button onClick={() => navegar("#/ventas/nueva")}>
                      <Plus className="size-4" /> Nueva venta
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <ListaVentas
                  ventas={ventas}
                  onAbrir={(id) => navegar(`#/ventas/${encodeURIComponent(id)}`)}
                />
              )}
            </>
          )}

          {tab === "cobrar" && (
            <CobrarReparacion
              onCobrada={(id) => {
                void cargar();
                navegar(`#/ventas/${encodeURIComponent(id)}`);
              }}
            />
          )}

          {tab === "cotizaciones" && (
            <ListaCotizaciones
              cotizaciones={cotizaciones}
              onCambio={() => void cargar()}
              onNueva={() => navegar("#/ventas/cotizacion")}
            />
          )}

          {tab === "porcobrar" && (
            <ListaCuentas
              cuentas={cuentas}
              onAbrir={(id) => navegar(`#/ventas/${encodeURIComponent(id)}`)}
            />
          )}

          {tab === "caja" && <Caja onCerrada={() => void cargar()} />}

          {tab === "precios" && <ListaPrecios servicios={servicios} />}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ListaVentas({
  ventas,
  onAbrir,
}: {
  ventas: VentaResumen[];
  onAbrir: (id: string) => void;
}) {
  const [busqueda, setBusqueda] = useState("");
  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return ventas;
    return ventas.filter((v) =>
      [v.numero, v.cliente, v.orden_numero].filter(Boolean).some((x) =>
        String(x).toLowerCase().includes(texto),
      ),
    );
  }, [ventas, busqueda]);

  return (
    <div className="space-y-3">
      <input
        className="h-9 w-full max-w-sm rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        placeholder="Buscar por número, cliente o guía"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
      />

      <Card className="hidden overflow-hidden py-0 lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Venta</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map((v) => {
              const pagada = Number(v.saldo) <= 0.009;
              return (
                <TableRow key={v.id} className="cursor-pointer" onClick={() => onAbrir(v.id)}>
                  <TableCell>
                    <p className="font-mono text-xs font-medium">{v.numero}</p>
                    <p className="text-xs text-muted-foreground">{verFecha(v.fecha)}</p>
                  </TableCell>
                  <TableCell className="text-sm">{v.cliente ?? "Cliente varios"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {v.tipo === "orden_servicio" ? `Reparación · ${v.orden_numero ?? "—"}` : "Mostrador"}
                  </TableCell>
                  <TableCell className="text-right text-sm font-medium tabular-nums">
                    {soles(v.total)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant="outline"
                      className={cn(
                        "font-medium tabular-nums",
                        pagada
                          ? "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                      )}
                    >
                      {pagada ? "Pagada" : soles(v.saldo)}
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

      <div className="space-y-2 lg:hidden">
        {visibles.map((v) => {
          const pagada = Number(v.saldo) <= 0.009;
          return (
            <button
              key={v.id}
              onClick={() => onAbrir(v.id)}
              className="w-full rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-medium">{v.numero}</p>
                  <p className="truncate text-sm">{v.cliente ?? "Cliente varios"}</p>
                  <p className="text-xs text-muted-foreground">{verFecha(v.fecha)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums">{soles(v.total)}</p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1 font-medium tabular-nums",
                      pagada
                        ? "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {pagada ? "Pagada" : `Debe ${soles(v.saldo)}`}
                  </Badge>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {visibles.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">Sin resultados.</p>
      )}
    </div>
  );
}

function ListaCuentas({
  cuentas,
  onAbrir,
}: {
  cuentas: CuentaPorCobrar[];
  onAbrir: (ventaId: string) => void;
}) {
  if (cuentas.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-muted">
            <Wallet className="size-5 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium">No hay cuentas por cobrar</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Todas las ventas están pagadas por completo.
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="hidden overflow-hidden py-0 lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Venta</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Vence</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Pagado</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              <TableHead className="w-8" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {cuentas.map((c) => (
              <TableRow
                key={c.venta_id}
                className="cursor-pointer"
                onClick={() => onAbrir(c.venta_id)}
              >
                <TableCell>
                  <p className="font-mono text-xs font-medium">{c.numero}</p>
                  <p className="text-xs text-muted-foreground">{verFecha(c.fecha)}</p>
                </TableCell>
                <TableCell className="text-sm">
                  <p>{c.cliente ?? "Cliente varios"}</p>
                  <p className="text-xs text-muted-foreground">{c.telefono ?? "Sin teléfono"}</p>
                </TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className={cn(
                      "font-normal",
                      c.vencida && "border-destructive/30 bg-destructive/10 text-destructive",
                    )}
                  >
                    {c.fecha_vencimiento ? verFecha(c.fecha_vencimiento) : "Sin fecha"}
                    {c.vencida ? " · vencida" : ""}
                  </Badge>
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">{soles(c.total)}</TableCell>
                <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                  {soles(c.pagado)}
                </TableCell>
                <TableCell className="text-right text-sm font-semibold tabular-nums">
                  {soles(c.saldo)}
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
        {cuentas.map((c) => (
          <button
            key={c.venta_id}
            onClick={() => onAbrir(c.venta_id)}
            className="w-full rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium">{c.numero}</p>
                <p className="truncate text-sm">{c.cliente ?? "Cliente varios"}</p>
                <p className="text-xs text-muted-foreground">
                  Vence {c.fecha_vencimiento ? verFecha(c.fecha_vencimiento) : "sin fecha"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold tabular-nums">{soles(c.saldo)}</p>
                <p className="text-[11px] text-muted-foreground">de {soles(c.total)}</p>
                {c.vencida && (
                  <Badge
                    variant="outline"
                    className="mt-1 border-destructive/30 bg-destructive/10 font-normal text-destructive"
                  >
                    Vencida
                  </Badge>
                )}
              </div>
            </div>
          </button>
        ))}
      </div>
    </>
  );
}

function ListaCotizaciones({
  cotizaciones,
  onCambio,
  onNueva,
}: {
  cotizaciones: Cotizacion[];
  onCambio: () => void;
  onNueva: () => void;
}) {
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function mover(cot: Cotizacion, estado: Cotizacion["estado"]) {
    setOcupado(cot.id);
    setError(null);
    try {
      await cambiarEstadoCotizacion(cot.id, estado);
      onCambio();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cambiar el estado.");
    } finally {
      setOcupado(null);
    }
  }

  if (cotizaciones.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <div className="flex size-11 items-center justify-center rounded-full bg-muted">
            <FileText className="size-5 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium">Todavía no hay cotizaciones</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Arma una cotización con dos o tres opciones para el mismo trabajo.
            </p>
          </div>
          <Button onClick={onNueva}>
            <Plus className="size-4" /> Nueva cotización
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}
      {cotizaciones.map((cot) => {
        const est = estadoCotizacion(cot.estado);
        return (
          <Card key={cot.id} className="py-5">
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-muted-foreground">{cot.numero}</p>
                  <p className="font-medium">{cot.clientes?.nombre ?? "Sin cliente"}</p>
                  <p className="text-xs text-muted-foreground">
                    {verFecha(cot.fecha)}
                    {cot.validez_hasta ? ` · válida hasta ${verFecha(cot.validez_hasta)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className={cn("font-medium", est.clase)}>
                    {est.etiqueta}
                  </Badge>
                  <span className="text-sm font-semibold tabular-nums">{soles(cot.total)}</span>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {cot.cotizacion_opciones?.map((op) => (
                  <div key={op.id} className="rounded-md border bg-muted/30 p-3 text-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-medium">{op.nombre}</p>
                      <span className="tabular-nums">{soles(op.total)}</span>
                    </div>
                    {op.descripcion && (
                      <p className="mt-0.5 text-xs text-muted-foreground">{op.descripcion}</p>
                    )}
                    <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                      {op.cotizacion_items?.map((it) => (
                        <li key={it.id}>
                          {it.cantidad} × {it.descripcion} — {soles(it.subtotal)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {cot.notas && <p className="text-sm text-muted-foreground">{cot.notas}</p>}

              {cot.estado !== "aceptada" && cot.estado !== "rechazada" && (
                <div className="flex flex-wrap gap-2">
                  {ESTADOS_COTIZACION.filter((e) => e.valor !== cot.estado).map((e) => (
                    <Button
                      key={e.valor}
                      variant="outline"
                      size="sm"
                      disabled={ocupado === cot.id}
                      onClick={() => void mover(cot, e.valor)}
                    >
                      {ocupado === cot.id && <Loader2 className="size-3.5 animate-spin" />}
                      Marcar {e.etiqueta.toLowerCase()}
                    </Button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function ListaPrecios({ servicios }: { servicios: Servicio[] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Precio sugerido por servicio del taller. Al abrir una guía se toma este precio y se puede
        ajustar.
      </p>
      <Card className="overflow-hidden py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Servicio</TableHead>
              <TableHead className="text-right">Precio base</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {servicios.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="font-mono text-xs text-muted-foreground">{s.codigo}</TableCell>
                <TableCell className="text-sm">{s.nombre}</TableCell>
                <TableCell className="text-right text-sm tabular-nums">
                  {soles(s.precio_base)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
