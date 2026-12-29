import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, Loader2, Plus, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SelectorMetodo from "@/components/metodo-pago";
import { puedeVerCaja, type Perfil } from "@/lib/auth";
import {
  cambiarEstado,
  hoyISO,
  nombreMetodo,
  obtenerVenta,
  registrarPago,
  registrarVenta,
  soles,
  verFechaHora,
  ventaDeOrden,
  type LineaVenta,
  type MetodoPago,
  type OrdenDetalle,
  type PagoEntrada,
  type RepuestoOrden,
  type VentaDetalle,
  type VentaResumen,
} from "@/lib/db";
import { cn } from "@/lib/utils";

type PagoLinea = { clave: string; metodo: MetodoPago; monto: string; referencia: string };

const nuevoPago = (monto = ""): PagoLinea => ({
  clave: crypto.randomUUID(),
  metodo: "efectivo",
  monto,
  referencia: "",
});

/**
 * Cobro de una guía desde su detalle: registra la venta con uno o varios
 * métodos de pago, deja saldo pendiente si hace falta y permite abonar
 * después. Solo se muestra a administración y recepción.
 */
export default function CobroGuia({
  orden,
  repuestos,
  perfil,
  onCambio,
}: {
  orden: OrdenDetalle;
  repuestos: RepuestoOrden[];
  perfil: Perfil | null;
  onCambio: () => Promise<void>;
}) {
  const puedeCobrar = puedeVerCaja(perfil?.rol);
  const [venta, setVenta] = useState<VentaResumen | null>(null);
  const [detalleVenta, setDetalleVenta] = useState<VentaDetalle | null>(null);
  const [cargando, setCargando] = useState(true);
  const [pagos, setPagos] = useState<PagoLinea[]>([]);
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [marcarEntregada, setMarcarEntregada] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [abono, setAbono] = useState<{ metodo: MetodoPago; monto: string; referencia: string }>({
    metodo: "efectivo",
    monto: "",
    referencia: "",
  });

  const repuestosPorCobrar = repuestos.filter((r) => !r.venta_id);
  const totalRepuestos = repuestosPorCobrar.reduce(
    (s, r) => s + r.cantidad * Number(r.precio_unitario),
    0,
  );
  const total = Number(orden.precio_servicio) + totalRepuestos;

  const cargarVenta = useCallback(async () => {
    setCargando(true);
    try {
      const v = await ventaDeOrden(orden.id);
      setVenta(v);
      setDetalleVenta(v ? await obtenerVenta(v.id) : null);
      if (v) {
        setAbono((a) => ({
          ...a,
          monto: Number(v.saldo) > 0.009 ? Number(v.saldo).toFixed(2) : "",
        }));
      }
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo leer el cobro de la guía.");
    } finally {
      setCargando(false);
    }
  }, [orden.id]);

  useEffect(() => {
    void cargarVenta();
  }, [cargarVenta, orden.estado]);

  useEffect(() => {
    if (!venta && pagos.length === 0 && total > 0) {
      setPagos([nuevoPago(total.toFixed(2))]);
    }
  }, [venta, pagos.length, total]);

  if (!puedeCobrar) return null;
  if (cargando) return null;

  const pagado = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const saldo = Math.max(0, total - pagado);

  function cambiarPago(clave: string, cambio: Partial<PagoLinea>) {
    setPagos((ps) => ps.map((p) => (p.clave === clave ? { ...p, ...cambio } : p)));
  }

  async function registrarCobro(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    if (venta) return;
    if (total <= 0) {
      setError("Esta guía no tiene precio de servicio ni repuestos. Guarda primero el diagnóstico.");
      return;
    }
    const validos = pagos.filter((p) => Number(p.monto) > 0);
    const suma = validos.reduce((s, p) => s + Number(p.monto), 0);
    if (suma > total + 0.01) {
      setError("Los pagos no pueden superar el total a cobrar.");
      return;
    }
    if (suma < total - 0.01 && !fechaVencimiento) {
      setError("Si queda saldo, indica la fecha en que el cliente pagará el resto.");
      return;
    }

    const items: LineaVenta[] = [
      {
        descripcion: orden.servicios?.nombre
          ? `${orden.servicios.nombre} · Mano de obra`
          : "Mano de obra",
        cantidad: 1,
        precio_unitario: Number(orden.precio_servicio),
      },
      ...repuestosPorCobrar.map((r) => ({
        orden_repuesto_id: r.id,
        descripcion: `${r.productos?.nombre ?? "Repuesto"} (${r.cantidad} ${r.productos?.unidad ?? "un"})`,
        cantidad: 1,
        precio_unitario: r.cantidad * Number(r.precio_unitario),
      })),
    ];
    const pagosEntrada: PagoEntrada[] = validos.map((p) => ({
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
        fechaVencimiento: total - suma > 0.009 ? fechaVencimiento : null,
      });

      let notaEstado = "";
      if (orden.estado !== "entregado" && marcarEntregada) {
        try {
          await cambiarEstado(orden.id, "entregado", "Equipo cobrado y entregado al cliente.");
        } catch (falla) {
          notaEstado = ` La venta quedó registrada, pero no se pudo marcar como entregada (${
            falla instanceof Error ? falla.message : "error"
          }). Cámbialo en Cambiar estado.`;
        }
      }

      await cargarVenta();
      await onCambio();
      setAviso(
        `Cobro registrado: venta ${resultado.numero} · ${
          resultado.saldo > 0.009
            ? `saldo pendiente ${soles(resultado.saldo)}`
            : "pagado completo"
        }.${notaEstado}`,
      );
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo registrar el cobro.");
    } finally {
      setGuardando(false);
    }
  }

  async function registrarAbono(e: React.FormEvent) {
    e.preventDefault();
    if (!venta) return;
    setError(null);
    setAviso(null);
    const monto = Number(abono.monto);
    if (!monto || monto <= 0) {
      setError("El monto del pago debe ser mayor a cero.");
      return;
    }
    if (monto > Number(venta.saldo) + 0.01) {
      setError("El monto supera el saldo pendiente.");
      return;
    }
    setGuardando(true);
    try {
      await registrarPago({
        ventaId: venta.id,
        monto,
        metodo: abono.metodo,
        referencia: abono.referencia.trim(),
        nota: "",
      });
      await cargarVenta();
      await onCambio();
      setAviso("Pago del saldo registrado.");
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo registrar el pago.");
    } finally {
      setGuardando(false);
    }
  }

  const banner = error ? (
    <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span className="leading-snug">{error}</span>
    </div>
  ) : aviso ? (
    <div className="flex items-start gap-2 rounded-md border border-teal-600/30 bg-teal-600/10 px-3 py-2 text-sm text-teal-800 dark:text-teal-300">
      <Check className="mt-0.5 size-4 shrink-0" />
      <span className="leading-snug">{aviso}</span>
    </div>
  ) : null;

  if (venta) {
    const diferencia = total - Number(venta.total);
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="size-4 text-muted-foreground" /> Cobro de la guía
          </CardTitle>
          <CardDescription>
            Venta <span className="font-mono">{venta.numero}</span> registrada. Ya no se puede
            cobrar dos veces esta guía.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {banner}
          <div className="space-y-1.5 rounded-lg border bg-muted/30 p-4">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Total</span>
              <span className="tabular-nums">{soles(Number(venta.total))}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Pagado</span>
              <span className="tabular-nums">{soles(Number(venta.pagado))}</span>
            </div>
            <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold">
              <span>Saldo pendiente</span>
              <span className="tabular-nums">{soles(Number(venta.saldo))}</span>
            </div>
          </div>

          {diferencia > 0.009 && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
              <span className="leading-snug">
                La guía suma ahora {soles(total)} (mano de obra y repuestos), pero la venta{" "}
                {venta.numero} se registró por {soles(Number(venta.total))}. Los {soles(diferencia)}{" "}
                de diferencia ya no se pueden agregar a esa venta: regístralos como venta de
                mostrador en Ventas.
              </span>
            </div>
          )}

          {detalleVenta && detalleVenta.pagos.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Pagos recibidos
              </p>
              <ul className="divide-y rounded-md border text-xs">
                {detalleVenta.pagos.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {nombreMetodo(p.metodo)}
                        {p.referencia ? ` · ${p.referencia}` : ""}
                      </p>
                      <p className="text-muted-foreground">{verFechaHora(p.fecha)}</p>
                    </div>
                    <span className="shrink-0 font-medium tabular-nums">{soles(Number(p.monto))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {Number(venta.saldo) > 0.009 && (
            <form onSubmit={registrarAbono} className="space-y-3 rounded-lg border p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Registrar pago del saldo
              </p>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Método de pago</Label>
                  <SelectorMetodo
                    valor={abono.metodo}
                    prefijoId="abono-metodo"
                    onChange={(metodo) => setAbono({ ...abono, metodo })}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="abono-monto">Monto (S/)</Label>
                    <Input
                      id="abono-monto"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={abono.monto}
                      onChange={(e) => setAbono({ ...abono, monto: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="abono-ref">Referencia (opcional)</Label>
                    <Input
                      id="abono-ref"
                      placeholder="Nro. de operación, voucher…"
                      value={abono.referencia}
                      onChange={(e) => setAbono({ ...abono, referencia: e.target.value })}
                    />
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={guardando}>
                  {guardando ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Wallet className="size-3.5" />
                  )}
                  Registrar pago
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    );
  }

  if (orden.estado !== "listo" && orden.estado !== "entregado") return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="size-4 text-muted-foreground" /> Cobro al entregar
        </CardTitle>
        <CardDescription>
          {orden.estado === "entregado"
            ? "Esta guía ya está entregada, pero no tiene venta registrada. Puedes registrar el cobro aquí."
            : "Registra cómo paga el cliente y entrega el equipo en un solo paso."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={registrarCobro} className="space-y-4">
          {banner}
          <div className="space-y-3">
            {pagos.map((p, i) => (
              <div key={p.clave} className="space-y-3 rounded-lg border p-3">
                <div className="space-y-1.5">
                  <Label>Método de pago</Label>
                  <SelectorMetodo
                    valor={p.metodo}
                    prefijoId={`pago-metodo-${i}`}
                    onChange={(metodo) => cambiarPago(p.clave, { metodo })}
                  />
                </div>
                <div className="grid gap-2 sm:grid-cols-12">
                  <div className="space-y-1.5 sm:col-span-4">
                    <Label htmlFor={`pago-monto-${i}`}>Monto (S/)</Label>
                    <Input
                      id={`pago-monto-${i}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={p.monto}
                      onChange={(e) => cambiarPago(p.clave, { monto: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-7">
                    <Label htmlFor={`pago-ref-${i}`}>Referencia (opcional)</Label>
                    <Input
                      id={`pago-ref-${i}`}
                      placeholder="Nro. de operación Yape, voucher…"
                      value={p.referencia}
                      onChange={(e) => cambiarPago(p.clave, { referencia: e.target.value })}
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
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setPagos((ps) => [...ps, nuevoPago(saldo > 0.009 ? saldo.toFixed(2) : "")])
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
              Cobrar todo en efectivo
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

          <div className="space-y-1.5 rounded-lg border bg-muted/30 p-4 text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Total a cobrar</span>
              <span className="tabular-nums">{soles(total)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Pagado ahora</span>
              <span className="tabular-nums">{soles(pagado)}</span>
            </div>
            <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold">
              <span>Saldo pendiente</span>
              <span className="tabular-nums">{soles(saldo)}</span>
            </div>
          </div>

          {orden.estado !== "entregado" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-teal-600"
                checked={marcarEntregada}
                onChange={(e) => setMarcarEntregada(e.target.checked)}
              />
              Marcar la guía como entregada al cliente
            </label>
          )}

          {orden.estado === "entregado" && (
            <p className={cn("text-xs", "text-muted-foreground")}>
              La guía ya figura como entregada; solo se registrará la venta y el ingreso en caja.
            </p>
          )}

          <Button type="submit" disabled={guardando || total <= 0}>
            {guardando ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Wallet className="size-4" />
            )}
            {guardando
              ? "Registrando cobro…"
              : orden.estado === "entregado"
                ? "Registrar cobro"
                : "Cobrar y entregar guía"}
          </Button>
          {total <= 0 && (
            <p className="text-xs text-muted-foreground">
              Primero guarda el precio del servicio en el diagnóstico.
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
