import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CreditCard, Loader2, Receipt } from "lucide-react";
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
  METODOS,
  nombreMetodo,
  obtenerVenta,
  registrarPago,
  soles,
  verFecha,
  verFechaHora,
  type MetodoPago,
  type VentaDetalle,
} from "@/lib/db";
import { cn } from "@/lib/utils";

export default function DetalleVenta({
  ventaId,
  onVolver,
  onCambio,
}: {
  ventaId: string;
  onVolver: () => void;
  onCambio: () => void;
}) {
  const [venta, setVenta] = useState<VentaDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [referencia, setReferencia] = useState("");
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const datos = await obtenerVenta(ventaId);
      setVenta(datos);
      setMonto(Number(datos.saldo) > 0.009 ? Number(datos.saldo).toFixed(2) : "");
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo leer la venta.");
    }
  }, [ventaId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardarPago(e: React.FormEvent) {
    e.preventDefault();
    if (!venta) return;

    const importe = Number(monto);
    if (!importe || importe <= 0) {
      setError("Escribe el monto que está pagando el cliente.");
      return;
    }
    if (importe > Number(venta.saldo) + 0.01) {
      setError(`El monto no puede pasar del saldo (${soles(venta.saldo)}).`);
      return;
    }

    setGuardando(true);
    setError(null);
    setAviso(null);
    try {
      const resultado = await registrarPago({
        ventaId,
        monto: importe,
        metodo,
        referencia,
        nota,
      });
      setAviso(`Pago registrado. Saldo pendiente: ${soles(resultado.saldo)}.`);
      setReferencia("");
      setNota("");
      await cargar();
      onCambio();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo registrar el pago.");
    } finally {
      setGuardando(false);
    }
  }

  if (!venta) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver
        </Button>
        {error ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {error}
          </div>
        ) : (
          <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Leyendo la venta…
          </div>
        )}
      </div>
    );
  }

  const pagada = Number(venta.saldo) <= 0.009;

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
        <ArrowLeft className="size-4" /> Volver a ventas
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-mono text-xl font-semibold tracking-tight">{venta.numero}</h1>
            <Badge
              variant="outline"
              className={cn(
                "font-medium",
                pagada
                  ? "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
              )}
            >
              {pagada ? "Pagada" : `Debe ${soles(venta.saldo)}`}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {verFecha(venta.fecha)} ·{" "}
            {venta.tipo === "orden_servicio"
              ? `Cobro de reparación ${venta.orden_numero ?? ""}`
              : "Venta de mostrador"}
            {venta.cliente ? ` · ${venta.cliente}` : " · Cliente varios"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Total</p>
          <p className="text-2xl font-semibold tabular-nums">{soles(venta.total)}</p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="leading-snug">{error}</span>
        </div>
      )}
      {aviso && (
        <div className="rounded-md border border-teal-600/30 bg-teal-600/10 px-3 py-2 text-sm text-teal-800 dark:text-teal-300">
          {aviso}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Detalle</CardTitle>
            <CardDescription>Lo que se cobró en esta venta.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Descripción</TableHead>
                  <TableHead className="text-right">Cant.</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  <TableHead className="pr-6 text-right">Subtotal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {venta.venta_items.map((it) => (
                  <TableRow key={it.id}>
                    <TableCell className="pl-6 text-sm">{it.descripcion}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">{it.cantidad}</TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {soles(it.precio_unitario)}
                    </TableCell>
                    <TableCell className="pr-6 text-right text-sm font-medium tabular-nums">
                      {soles(it.subtotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cobros</CardTitle>
            <CardDescription>Pagos registrados a esta venta.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {venta.pagos.length === 0 && (
              <p className="text-sm text-muted-foreground">Todavía no hay pagos.</p>
            )}
            <ul className="divide-y">
              {venta.pagos.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{nombreMetodo(p.metodo)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {verFechaHora(p.fecha)}
                      {p.referencia ? ` · ${p.referencia}` : ""}
                    </p>
                    {p.nota && <p className="text-xs text-muted-foreground">{p.nota}</p>}
                  </div>
                  <span className="shrink-0 text-sm tabular-nums">{soles(p.monto)}</span>
                </li>
              ))}
            </ul>

            <div className="space-y-1 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total</span>
                <span className="tabular-nums">{soles(venta.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pagado</span>
                <span className="tabular-nums">{soles(venta.pagado)}</span>
              </div>
              <div className="flex justify-between font-medium">
                <span>Saldo</span>
                <span
                  className={cn(
                    "tabular-nums",
                    pagada ? "" : "text-amber-700 dark:text-amber-400",
                  )}
                >
                  {soles(venta.saldo)}
                </span>
              </div>
              {venta.fecha_vencimiento && !pagada && (
                <p className="pt-1 text-xs text-muted-foreground">
                  Pago acordado para {verFecha(venta.fecha_vencimiento)}.
                </p>
              )}
            </div>

            {pagada ? (
              <p className="flex items-center gap-2 rounded-md bg-teal-600/10 px-3 py-2 text-sm text-teal-800 dark:text-teal-300">
                <Receipt className="size-4 shrink-0" /> Venta cobrada por completo.
              </p>
            ) : (
              <form onSubmit={guardarPago} className="space-y-3 border-t pt-3">
                <p className="text-sm font-medium">Registrar un abono</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="monto-pago">Monto (S/)</Label>
                    <Input
                      id="monto-pago"
                      type="number"
                      min="0"
                      step="0.01"
                      value={monto}
                      onChange={(e) => setMonto(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Método</Label>
                    <Select value={metodo} onValueChange={(v) => setMetodo(v as MetodoPago)}>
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
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="ref-pago">Referencia (opcional)</Label>
                    <Input
                      id="ref-pago"
                      placeholder="Nro. de operación, voucher"
                      value={referencia}
                      onChange={(e) => setReferencia(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="nota-pago">Nota (opcional)</Label>
                    <Input
                      id="nota-pago"
                      placeholder="Abono acordado con el cliente"
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={guardando}>
                  {guardando ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CreditCard className="size-4" />
                  )}
                  Registrar pago
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
