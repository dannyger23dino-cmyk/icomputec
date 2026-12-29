import { useState } from "react";
import { AlertCircle, Check, Loader2, Plus, Wallet, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SelectorMetodo from "@/components/metodo-pago";
import { puedeVerCaja, type Perfil } from "@/lib/auth";
import {
  cobrarRepuestoOrden,
  hoyISO,
  soles,
  type MetodoPago,
  type RepuestoOrden,
} from "@/lib/db";

type PagoLinea = {
  id: string;
  metodo: MetodoPago;
  monto: string;
  referencia: string;
};

const nuevoPago = (monto: string): PagoLinea => ({
  id: crypto.randomUUID(),
  metodo: "efectivo",
  monto,
  referencia: "",
});

export default function CobroRepuesto({
  item,
  perfil,
  onCobrado,
}: {
  item: RepuestoOrden;
  perfil: Perfil | null;
  onCobrado: () => Promise<void>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [pagos, setPagos] = useState<PagoLinea[]>([
    nuevoPago((item.cantidad * Number(item.precio_unitario)).toFixed(2)),
  ]);
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!puedeVerCaja(perfil?.rol)) return null;
  if (item.venta_id) {
    return <p className="text-xs font-medium text-teal-700 dark:text-teal-300">Ya cobrado · no se cobrará otra vez</p>;
  }

  const total = item.cantidad * Number(item.precio_unitario);
  const pagado = pagos.reduce((suma, pago) => suma + (Number(pago.monto) || 0), 0);
  const saldo = Math.max(0, total - pagado);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    const validos = pagos.filter((pago) => Number(pago.monto) > 0);
    const suma = validos.reduce((subtotal, pago) => subtotal + Number(pago.monto), 0);

    if (total <= 0) {
      setError("Este repuesto no tiene un precio para cobrar por separado.");
      return;
    }
    if (suma <= 0) {
      setError("Agrega un pago mayor a cero.");
      return;
    }
    if (suma > total + 0.01) {
      setError("Los pagos no pueden superar el importe del repuesto.");
      return;
    }
    if (suma < total - 0.01 && !fechaVencimiento) {
      setError("Si queda saldo, indica la fecha en que se pagará.");
      return;
    }

    setGuardando(true);
    try {
      const resultado = await cobrarRepuestoOrden({
        itemId: item.id,
        pagos: validos.map((pago) => ({
          monto: Number(pago.monto),
          metodo: pago.metodo,
          referencia: pago.referencia.trim() || undefined,
        })),
        fechaVencimiento: saldo > 0.009 ? fechaVencimiento : null,
      });
      setAviso(
        resultado.saldo > 0.009
          ? `Cobro ${resultado.numero} registrado; queda ${soles(resultado.saldo)} pendiente.`
          : `Repuesto cobrado · venta ${resultado.numero}.`,
      );
      await onCobrado();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cobrar el repuesto.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-2">
      {!abierto ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setAbierto(true)} disabled={total <= 0}>
          <Wallet className="size-3.5" /> Cobrar por separado
        </Button>
      ) : (
        <form onSubmit={guardar} className="space-y-3 rounded-lg border bg-muted/20 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold">Cobrar repuesto · {soles(total)}</p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Cancelar cobro del repuesto"
              className="size-7"
              onClick={() => {
                setAbierto(false);
                setError(null);
                setAviso(null);
              }}
            >
              <X className="size-3.5" />
            </Button>
          </div>
          {error && (
            <p className="flex items-start gap-1.5 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {error}
            </p>
          )}
          {aviso && (
            <p className="flex items-start gap-1.5 text-xs text-teal-700 dark:text-teal-300">
              <Check className="mt-0.5 size-3.5 shrink-0" /> {aviso}
            </p>
          )}
          {pagos.map((pago, indice) => (
            <div key={pago.id} className="space-y-2 rounded-md border bg-background p-2.5">
              <div className="space-y-1">
                <Label>Método de pago</Label>
                <SelectorMetodo
                  valor={pago.metodo}
                  prefijoId={`repuesto-${item.id}-${indice}`}
                  onChange={(metodo) =>
                    setPagos((lineas) =>
                      lineas.map((linea) => (linea.id === pago.id ? { ...linea, metodo } : linea)),
                    )
                  }
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`repuesto-monto-${item.id}-${indice}`}>Monto (S/)</Label>
                  <Input
                    id={`repuesto-monto-${item.id}-${indice}`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={pago.monto}
                    onChange={(e) =>
                      setPagos((lineas) =>
                        lineas.map((linea) =>
                          linea.id === pago.id ? { ...linea, monto: e.target.value } : linea,
                        ),
                      )
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`repuesto-ref-${item.id}-${indice}`}>Referencia (opcional)</Label>
                  <Input
                    id={`repuesto-ref-${item.id}-${indice}`}
                    placeholder="N.º de operación o voucher"
                    value={pago.referencia}
                    onChange={(e) =>
                      setPagos((lineas) =>
                        lineas.map((linea) =>
                          linea.id === pago.id ? { ...linea, referencia: e.target.value } : linea,
                        ),
                      )
                    }
                  />
                </div>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setPagos((lineas) => [...lineas, nuevoPago(saldo > 0.009 ? saldo.toFixed(2) : "")])
            }
          >
            <Plus className="size-3.5" /> Agregar otro método
          </Button>
          {saldo > 0.009 && (
            <div className="space-y-1">
              <Label htmlFor={`repuesto-vencimiento-${item.id}`}>Fecha de pago del saldo</Label>
              <Input
                id={`repuesto-vencimiento-${item.id}`}
                type="date"
                min={hoyISO()}
                value={fechaVencimiento}
                onChange={(e) => setFechaVencimiento(e.target.value)}
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Ya se descontó del inventario al agregarlo a la guía; este cobro no vuelve a mover el stock.
          </p>
          <Button type="submit" size="sm" disabled={guardando}>
            {guardando ? <Loader2 className="size-3.5 animate-spin" /> : <Wallet className="size-3.5" />}
            Registrar cobro
          </Button>
        </form>
      )}
    </div>
  );
}
