import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  ClipboardList,
  Loader2,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  cambiarEstado,
  hoyISO,
  listarOrdenes,
  METODOS,
  obtenerOrden,
  registrarVenta,
  repuestosDeOrden,
  soles,
  verFecha,
  ventaDeOrden,
  type LineaVenta,
  type MetodoPago,
  type OrdenDetalle,
  type OrdenLista,
  type PagoEntrada,
  type RepuestoOrden,
  type VentaResumen,
} from "@/lib/db";

type PagoLinea = { clave: string; metodo: MetodoPago; monto: string; referencia: string };

const nuevoPago = (monto = ""): PagoLinea => ({
  clave: crypto.randomUUID(),
  metodo: "efectivo",
  monto,
  referencia: "",
});

export default function CobrarReparacion({
  onCobrada,
}: {
  onCobrada: (ventaId: string) => void;
}) {
  const [ordenes, setOrdenes] = useState<OrdenLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [elegida, setElegida] = useState<string | null>(null);
  const [orden, setOrden] = useState<OrdenDetalle | null>(null);
  const [repuestos, setRepuestos] = useState<RepuestoOrden[]>([]);
  const [ventaPrevia, setVentaPrevia] = useState<VentaResumen | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  const [pagos, setPagos] = useState<PagoLinea[]>([nuevoPago()]);
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [marcarEntregada, setMarcarEntregada] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    listarOrdenes()
      .then((todas) => setOrdenes(todas.filter((o) => o.estado === "listo")))
      .catch((e: Error) => setError(e.message))
      .finally(() => setCargando(false));
  }, []);

  const abrir = useCallback(async (id: string) => {
    setElegida(id);
    setCargandoDetalle(true);
    setError(null);
    setOrden(null);
    setRepuestos([]);
    setVentaPrevia(null);
    try {
      const [detalle, reps, previa] = await Promise.all([
        obtenerOrden(id),
        repuestosDeOrden(id),
        ventaDeOrden(id),
      ]);
      setOrden(detalle);
      setRepuestos(reps);
      setVentaPrevia(previa);

      const total =
        Number(detalle.precio_servicio) +
        reps.reduce((s, r) => s + r.cantidad * Number(r.precio_unitario), 0);
      setPagos([nuevoPago(total > 0 ? total.toFixed(2) : "")]);
      setFechaVencimiento("");
      setMarcarEntregada(true);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo abrir la guía.");
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  const totalRepuestos = useMemo(
    () => repuestos.reduce((s, r) => s + r.cantidad * Number(r.precio_unitario), 0),
    [repuestos],
  );

  const total = orden ? Number(orden.precio_servicio) + totalRepuestos : 0;
  const pagado = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const saldo = Math.max(0, total - pagado);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!orden) return;
    setError(null);

    if (total <= 0) {
      setError("Esta guía no tiene precio de servicio ni repuestos. Completa el diagnóstico antes de cobrar.");
      return;
    }

    const pagosValidos = pagos.filter((p) => Number(p.monto) > 0);
    const sumaPagos = pagosValidos.reduce((s, p) => s + Number(p.monto), 0);
    if (sumaPagos > total + 0.01) {
      setError("Los pagos no pueden superar el total a cobrar.");
      return;
    }
    if (sumaPagos < total - 0.01 && !fechaVencimiento) {
      setError("Si queda saldo, indica la fecha en que el cliente pagará el resto.");
      return;
    }

    // Los repuestos ya descontaron stock al usarse en la guía, por eso se
    // cobran como líneas manuales y no vuelven a moverse del inventario.
    const items: LineaVenta[] = [
      {
        descripcion: orden.servicios?.nombre
          ? `${orden.servicios.nombre} · Mano de obra`
          : "Mano de obra",
        cantidad: 1,
        precio_unitario: Number(orden.precio_servicio),
      },
      ...repuestos.map((r) => ({
        descripcion: `${r.productos?.nombre ?? "Repuesto"} (${r.cantidad} ${r.productos?.unidad ?? "un"})`,
        cantidad: 1,
        precio_unitario: r.cantidad * Number(r.precio_unitario),
      })),
    ];

    const pagosEntrada: PagoEntrada[] = pagosValidos.map((p) => ({
      monto: Number(p.monto),
      metodo: p.metodo,
      referencia: p.referencia.trim() || undefined,
    }));

    setGuardando(true);
    try {
      const resultado = await registrarVenta({
        clienteId: orden.equipos?.clientes?.id ?? null,
        ordenId: orden.id,
        items,
        pagos: pagosEntrada,
        fechaVencimiento: saldo > 0 ? fechaVencimiento : null,
      });

      if (marcarEntregada) {
        await cambiarEstado(orden.id, "entregado", "Equipo cobrado y entregado al cliente.");
      }

      onCobrada(resultado.venta_id);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cobrar la reparación.");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Buscando equipos listos…
      </div>
    );
  }

  if (elegida) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" size="sm" onClick={() => setElegida(null)} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver a la lista
        </Button>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {cargandoDetalle && (
          <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Leyendo la guía…
          </div>
        )}

        {orden && ventaPrevia && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
            La guía {orden.numero} ya tiene la venta {ventaPrevia.numero} registrada. No se puede
            cobrar dos veces.
          </div>
        )}

        {orden && !ventaPrevia && (
          <form onSubmit={guardar} className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Cobrar {orden.numero}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {orden.equipos?.clientes?.nombre ?? "Sin cliente"} ·{" "}
                {orden.equipos?.tipo ?? "Equipo"} {orden.equipos?.marca ?? ""}{" "}
                {orden.equipos?.modelo ?? ""} · ingresó el {verFecha(orden.fecha_ingreso)}
              </p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Qué se cobra</CardTitle>
                <CardDescription>
                  Mano de obra del diagnóstico más los repuestos que se usaron en esta guía.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Concepto</TableHead>
                      <TableHead className="pr-6 text-right">Importe</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="pl-6 text-sm">
                        Mano de obra
                        <span className="block text-xs text-muted-foreground">
                          {orden.servicios?.nombre ?? "Servicio del taller"}
                        </span>
                      </TableCell>
                      <TableCell className="pr-6 text-right text-sm tabular-nums">
                        {soles(orden.precio_servicio)}
                      </TableCell>
                    </TableRow>
                    {repuestos.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="pl-6 text-sm">
                          {r.productos?.nombre ?? "Repuesto"}
                          <span className="block text-xs text-muted-foreground">
                            {r.cantidad} × {soles(r.precio_unitario)}
                          </span>
                        </TableCell>
                        <TableCell className="pr-6 text-right text-sm tabular-nums">
                          {soles(r.cantidad * Number(r.precio_unitario))}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow>
                      <TableCell className="pl-6 text-sm font-medium">Total a cobrar</TableCell>
                      <TableCell className="pr-6 text-right text-sm font-semibold tabular-nums">
                        {soles(total)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Cobro</CardTitle>
                <CardDescription>
                  Si el cliente deja saldo, queda registrado en cuentas por cobrar.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {pagos.map((p) => (
                  <div key={p.clave} className="grid gap-3 sm:grid-cols-12">
                    <div className="space-y-1.5 sm:col-span-3">
                      <Label>Método</Label>
                      <Select
                        value={p.metodo}
                        onValueChange={(v) =>
                          setPagos((ps) =>
                            ps.map((x) =>
                              x.clave === p.clave ? { ...x, metodo: v as MetodoPago } : x,
                            ),
                          )
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {METODOS.map((m) => (
                            <SelectItem key={m.valor} value={m.valor}>
                              {m.etiqueta}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-3">
                      <Label>Monto (S/)</Label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={p.monto}
                        onChange={(e) =>
                          setPagos((ps) =>
                            ps.map((x) =>
                              x.clave === p.clave ? { ...x, monto: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-5">
                      <Label>Referencia (opcional)</Label>
                      <Input
                        placeholder="Nro. de operación Yape, voucher"
                        value={p.referencia}
                        onChange={(e) =>
                          setPagos((ps) =>
                            ps.map((x) =>
                              x.clave === p.clave ? { ...x, referencia: e.target.value } : x,
                            ),
                          )
                        }
                      />
                    </div>
                    <div className="flex items-end sm:col-span-1">
                      {pagos.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Quitar pago"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => setPagos((ps) => ps.filter((x) => x.clave !== p.clave))}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setPagos((ps) => [...ps, nuevoPago(saldo > 0 ? saldo.toFixed(2) : "")])
                    }
                  >
                    <Plus className="size-4" /> Agregar otro pago
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPagos([nuevoPago(total.toFixed(2))])}
                  >
                    Cobrar el total en efectivo
                  </Button>
                </div>

                {saldo > 0.009 && (
                  <div className="space-y-1.5 sm:max-w-xs">
                    <Label htmlFor="venc-cobro">Fecha de pago del saldo</Label>
                    <Input
                      id="venc-cobro"
                      type="date"
                      min={hoyISO()}
                      value={fechaVencimiento}
                      onChange={(e) => setFechaVencimiento(e.target.value)}
                    />
                  </div>
                )}

                <div className="space-y-1 rounded-lg border bg-muted/30 p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total a cobrar</span>
                    <span className="font-medium tabular-nums">{soles(total)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pagado ahora</span>
                    <span className="tabular-nums">{soles(pagado)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-1">
                    <span className="font-medium">Saldo pendiente</span>
                    <span className="font-semibold tabular-nums">{soles(saldo)}</span>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-teal-600"
                    checked={marcarEntregada}
                    onChange={(e) => setMarcarEntregada(e.target.checked)}
                  />
                  Marcar la guía como entregada al cliente
                </label>
              </CardContent>
            </Card>

            <div className="flex flex-wrap gap-3 pb-4">
              <Button type="submit" disabled={guardando}>
                {guardando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Wallet className="size-4" />
                )}
                {guardando ? "Cobrando…" : "Registrar cobro"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setElegida(null)}
                disabled={guardando}
              >
                Cancelar
              </Button>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {ordenes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-muted">
              <ClipboardList className="size-5 text-muted-foreground" />
            </div>
            <div>
              <p className="font-medium">No hay equipos listos para cobrar</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Cuando un técnico marque una guía como “Listo para entrega”, aparecerá aquí.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {ordenes.length} equipo(s) listo(s) para entrega.
          </p>

          <Card className="hidden overflow-hidden py-0 lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Guía</TableHead>
                  <TableHead>Cliente y equipo</TableHead>
                  <TableHead>Servicio</TableHead>
                  <TableHead className="text-right">Mano de obra</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenes.map((o) => (
                  <TableRow key={o.id} className="cursor-pointer" onClick={() => void abrir(o.id)}>
                    <TableCell>
                      <p className="font-mono text-xs font-medium">{o.numero}</p>
                      <p className="text-xs text-muted-foreground">
                        Compromiso {verFecha(o.fecha_compromiso)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm">{o.equipos?.clientes?.nombre ?? "Sin cliente"}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.equipos?.tipo} {o.equipos?.marca ?? ""} {o.equipos?.modelo ?? ""}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {o.servicios?.nombre ?? "—"}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {soles(o.precio_servicio)}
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
            {ordenes.map((o) => (
              <button
                key={o.id}
                onClick={() => void abrir(o.id)}
                className="w-full rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium">{o.numero}</p>
                    <p className="truncate text-sm">{o.equipos?.clientes?.nombre ?? "Sin cliente"}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {o.equipos?.tipo} {o.equipos?.marca ?? ""} · {o.servicios?.nombre ?? "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums">{soles(o.precio_servicio)}</p>
                    <Badge
                      variant="outline"
                      className="mt-1 border-teal-500/30 bg-teal-500/10 font-normal text-teal-700 dark:text-teal-300"
                    >
                      Listo
                    </Badge>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
