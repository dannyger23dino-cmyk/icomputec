import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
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
  hoyISO,
  listarProductos,
  listarServicios,
  METODOS,
  registrarVenta,
  soles,
  unidadesDisponibles,
  type ClienteEncontrado,
  type LineaVenta,
  type MetodoPago,
  type PagoEntrada,
  type Producto,
  type Servicio,
} from "@/lib/db";
import BuscadorCliente from "@/screens/BuscadorCliente";

type TipoItem = "producto" | "servicio" | "manual";

type Linea = {
  clave: string;
  tipo: TipoItem;
  productoId: string;
  servicioId: string;
  unidadId: string;
  unidades: { id: string; numero_serie: string }[];
  descripcion: string;
  cantidad: string;
  precio: string;
  cargandoUnidades: boolean;
};

type PagoLinea = {
  clave: string;
  metodo: MetodoPago;
  monto: string;
  referencia: string;
};

const nuevaLinea = (tipo: TipoItem = "producto"): Linea => ({
  clave: crypto.randomUUID(),
  tipo,
  productoId: "",
  servicioId: "",
  unidadId: "",
  unidades: [],
  descripcion: "",
  cantidad: "1",
  precio: "0",
  cargandoUnidades: false,
});

const nuevoPago = (monto = ""): PagoLinea => ({
  clave: crypto.randomUUID(),
  metodo: "efectivo",
  monto,
  referencia: "",
});

export default function VentaForm({
  onCancelar,
  onCreada,
}: {
  onCancelar: () => void;
  onCreada: (ventaId: string) => void;
}) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [cliente, setCliente] = useState<ClienteEncontrado | null>(null);
  const [sinCliente, setSinCliente] = useState(false);
  const [lineas, setLineas] = useState<Linea[]>([nuevaLinea()]);
  const [pagos, setPagos] = useState<PagoLinea[]>([nuevoPago()]);
  const [fechaVencimiento, setFechaVencimiento] = useState("");
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listarProductos(), listarServicios()])
      .then(([p, s]) => {
        setProductos(p);
        setServicios(s);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setCargando(false));
  }, []);

  const producto = (id: string) => productos.find((p) => p.id === id);

  const total = useMemo(
    () =>
      lineas.reduce(
        (suma, l) => suma + (Number(l.cantidad) || 0) * (Number(l.precio) || 0),
        0,
      ),
    [lineas],
  );

  const pagado = useMemo(
    () => pagos.reduce((suma, p) => suma + (Number(p.monto) || 0), 0),
    [pagos],
  );

  const saldo = Math.max(0, total - pagado);

  function cambiarLinea(clave: string, cambios: Partial<Linea>) {
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  }

  async function elegirProducto(clave: string, productoId: string) {
    const p = producto(productoId);
    if (!p) return;

    if (p.control_stock === "serie") {
      cambiarLinea(clave, {
        productoId,
        servicioId: "",
        precio: String(p.precio_venta),
        cantidad: "1",
        unidadId: "",
        unidades: [],
        cargandoUnidades: true,
      });
      try {
        const unidades = await unidadesDisponibles(productoId);
        cambiarLinea(clave, { unidades, cargandoUnidades: false });
      } catch (falla) {
        cambiarLinea(clave, { cargandoUnidades: false });
        setError(falla instanceof Error ? falla.message : "No se pudieron leer los seriales.");
      }
      return;
    }

    cambiarLinea(clave, {
      productoId,
      servicioId: "",
      precio: String(p.precio_venta),
      cantidad: "1",
      unidadId: "",
      unidades: [],
    });
  }

  function elegirServicio(clave: string, servicioId: string) {
    const s = servicios.find((x) => x.id === servicioId);
    cambiarLinea(clave, {
      servicioId,
      productoId: "",
      unidadId: "",
      unidades: [],
      precio: s ? String(s.precio_base) : "0",
      cantidad: "1",
    });
  }

  function cambiarTipo(clave: string, tipo: TipoItem) {
    setLineas((ls) =>
      ls.map((l) =>
        l.clave === clave
          ? {
              ...l,
              tipo,
              productoId: "",
              servicioId: "",
              unidadId: "",
              unidades: [],
              descripcion: "",
              cantidad: "1",
              precio: "0",
            }
          : l,
      ),
    );
  }

  function cobrarTodo() {
    setPagos([nuevoPago(total > 0 ? total.toFixed(2) : "")]);
  }

  async function guardar() {
    setError(null);

    if (!cliente && !sinCliente) {
      setError("Busca al cliente o marca “Cliente varios” si no quieres registrarlo.");
      return;
    }

    const validas = lineas.filter(
      (l) =>
        (l.tipo === "producto" && l.productoId) ||
        (l.tipo === "servicio" && l.servicioId) ||
        (l.tipo === "manual" && l.descripcion.trim()),
    );

    if (validas.length === 0) {
      setError("Agrega al menos un producto o servicio a la venta.");
      return;
    }

    for (const l of validas) {
      const cantidad = Number(l.cantidad);
      if (!cantidad || cantidad <= 0) {
        setError("Cada línea necesita una cantidad mayor a cero.");
        return;
      }
      if (l.tipo === "producto") {
        const p = producto(l.productoId);
        if (!p) continue;
        if (p.control_stock === "serie") {
          if (!l.unidadId) {
            setError(`${p.nombre}: elige el número de serie que se vende.`);
            return;
          }
        } else if (cantidad > p.stock_actual) {
          setError(`${p.nombre}: solo hay ${p.stock_actual} ${p.unidad}(s) en stock.`);
          return;
        }
      }
      if (Number(l.precio) < 0) {
        setError("El precio no puede ser negativo.");
        return;
      }
    }

    const pagosValidos = pagos.filter((p) => Number(p.monto) > 0);
    const sumaPagos = pagosValidos.reduce((s, p) => s + Number(p.monto), 0);
    if (sumaPagos > total + 0.01) {
      setError("Los pagos no pueden superar el total de la venta.");
      return;
    }
    if (sumaPagos < total - 0.01 && !fechaVencimiento) {
      setError("Si queda saldo, indica la fecha en que el cliente pagará el resto.");
      return;
    }

    const items: LineaVenta[] = validas.map((l) => {
      if (l.tipo === "producto") {
        const p = producto(l.productoId)!;
        return {
          producto_id: l.productoId,
          unidad_id: p.control_stock === "serie" ? l.unidadId : null,
          descripcion: p.nombre,
          cantidad: Number(l.cantidad),
          precio_unitario: Number(l.precio) || 0,
        };
      }
      if (l.tipo === "servicio") {
        const s = servicios.find((x) => x.id === l.servicioId);
        return {
          servicio_id: l.servicioId,
          descripcion: s?.nombre ?? "Servicio",
          cantidad: Number(l.cantidad),
          precio_unitario: Number(l.precio) || 0,
        };
      }
      return {
        descripcion: l.descripcion.trim(),
        cantidad: Number(l.cantidad),
        precio_unitario: Number(l.precio) || 0,
      };
    });

    const pagosEntrada: PagoEntrada[] = pagosValidos.map((p) => ({
      monto: Number(p.monto),
      metodo: p.metodo,
      referencia: p.referencia.trim() || undefined,
    }));

    setGuardando(true);
    try {
      const resultado = await registrarVenta({
        clienteId: sinCliente ? null : (cliente?.id ?? null),
        ordenId: null,
        items,
        pagos: pagosEntrada,
        fechaVencimiento: saldo > 0 ? fechaVencimiento : null,
      });
      onCreada(resultado.venta_id);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo registrar la venta.");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Cargando catálogo…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Button type="button" variant="ghost" size="sm" onClick={onCancelar} className="-ml-2">
        <ArrowLeft className="size-4" /> Volver a ventas
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nueva venta de mostrador</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Laptops, repuestos, accesorios o servicios vendidos directamente en el taller.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="leading-snug">{error}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cliente</CardTitle>
          <CardDescription>Busca por DNI o RUC; si es nuevo, se crea aquí mismo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-teal-600"
              checked={sinCliente}
              onChange={(e) => {
                setSinCliente(e.target.checked);
                if (e.target.checked) setCliente(null);
              }}
            />
            Cliente varios (no registrar sus datos)
          </label>
          {!sinCliente && <BuscadorCliente valor={cliente} onCambio={setCliente} />}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Qué se vende</CardTitle>
          <CardDescription>
            El precio se toma del catálogo y puedes ajustarlo. Los productos con serie piden elegir
            la unidad exacta.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {lineas.map((l, i) => {
            const p = l.tipo === "producto" ? producto(l.productoId) : undefined;
            return (
              <div key={l.clave} className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Línea {i + 1}
                  </p>
                  {lineas.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Quitar línea"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setLineas((ls) => ls.filter((x) => x.clave !== l.clave))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-6">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label>Tipo</Label>
                    <Select
                      value={l.tipo}
                      onValueChange={(v) => cambiarTipo(l.clave, v as TipoItem)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="producto">Producto</SelectItem>
                        <SelectItem value="servicio">Servicio</SelectItem>
                        <SelectItem value="manual">Otro / manual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {l.tipo === "producto" && (
                    <div className="space-y-1.5 sm:col-span-4">
                      <Label>Producto</Label>
                      <Select
                        value={l.productoId || undefined}
                        onValueChange={(v) => void elegirProducto(l.clave, v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Elige el producto" />
                        </SelectTrigger>
                        <SelectContent>
                          {productos.map((prod) => (
                            <SelectItem
                              key={prod.id}
                              value={prod.id}
                              disabled={prod.stock_actual <= 0}
                            >
                              {prod.nombre} · stock {prod.stock_actual}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {l.tipo === "servicio" && (
                    <div className="space-y-1.5 sm:col-span-4">
                      <Label>Servicio</Label>
                      <Select
                        value={l.servicioId || undefined}
                        onValueChange={(v) => elegirServicio(l.clave, v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Elige el servicio" />
                        </SelectTrigger>
                        <SelectContent>
                          {servicios.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.nombre} · {soles(s.precio_base)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {l.tipo === "manual" && (
                    <div className="space-y-1.5 sm:col-span-4">
                      <Label htmlFor={`desc-${l.clave}`}>Descripción</Label>
                      <Input
                        id={`desc-${l.clave}`}
                        placeholder="Instalación de sistema y respaldo"
                        value={l.descripcion}
                        onChange={(e) => cambiarLinea(l.clave, { descripcion: e.target.value })}
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <Label htmlFor={`cant-${l.clave}`}>Cantidad</Label>
                    <Input
                      id={`cant-${l.clave}`}
                      type="number"
                      min="1"
                      value={l.cantidad}
                      disabled={p?.control_stock === "serie"}
                      onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`precio-${l.clave}`}>Precio unit. (S/)</Label>
                    <Input
                      id={`precio-${l.clave}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={l.precio}
                      onChange={(e) => cambiarLinea(l.clave, { precio: e.target.value })}
                    />
                  </div>

                  <div className="flex items-end">
                    <div className="w-full rounded-md bg-muted px-3 py-2 text-right text-sm tabular-nums">
                      {soles((Number(l.cantidad) || 0) * (Number(l.precio) || 0))}
                    </div>
                  </div>
                </div>

                {p?.control_stock === "serie" && (
                  <div className="space-y-1.5">
                    <Label>Número de serie que se vende</Label>
                    {l.cargandoUnidades ? (
                      <p className="text-xs text-muted-foreground">Leyendo las unidades…</p>
                    ) : l.unidades.length === 0 ? (
                      <p className="text-xs text-destructive">
                        Este producto no tiene unidades disponibles.
                      </p>
                    ) : (
                      <Select
                        value={l.unidadId || undefined}
                        onValueChange={(v) => cambiarLinea(l.clave, { unidadId: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Elige el serial" />
                        </SelectTrigger>
                        <SelectContent>
                          {l.unidades.map((u) => (
                            <SelectItem key={u.id} value={u.id}>
                              {u.numero_serie}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLineas((ls) => [...ls, nuevaLinea()])}
            >
              <Plus className="size-4" /> Agregar producto
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLineas((ls) => [...ls, nuevaLinea("servicio")])}
            >
              <Plus className="size-4" /> Agregar servicio
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLineas((ls) => [...ls, nuevaLinea("manual")])}
            >
              <Plus className="size-4" /> Agregar línea manual
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cobro</CardTitle>
          <CardDescription>
            Puedes dividir el pago entre varios métodos. Si cobras menos que el total, la diferencia
            queda como cuenta por cobrar.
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
                      ps.map((x) => (x.clave === p.clave ? { ...x, metodo: v as MetodoPago } : x)),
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
                      ps.map((x) => (x.clave === p.clave ? { ...x, monto: e.target.value } : x)),
                    )
                  }
                />
              </div>
              <div className="space-y-1.5 sm:col-span-5">
                <Label>Referencia (opcional)</Label>
                <Input
                  placeholder="Nro. de operación Yape, voucher, etc."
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
              onClick={() => setPagos((ps) => [...ps, nuevoPago(saldo > 0 ? saldo.toFixed(2) : "")])}
            >
              <Plus className="size-4" /> Agregar otro pago
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={cobrarTodo}>
              Cobrar el total en efectivo
            </Button>
          </div>

          {saldo > 0.009 && (
            <div className="space-y-1.5 sm:max-w-xs">
              <Label htmlFor="vencimiento">Fecha de pago del saldo</Label>
              <Input
                id="vencimiento"
                type="date"
                min={hoyISO()}
                value={fechaVencimiento}
                onChange={(e) => setFechaVencimiento(e.target.value)}
              />
            </div>
          )}

          <div className="space-y-1 rounded-lg border bg-muted/30 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total de la venta</span>
              <span className="font-medium tabular-nums">{soles(total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pagado ahora</span>
              <span className="tabular-nums">{soles(pagado)}</span>
            </div>
            <div className="flex justify-between border-t pt-1">
              <span className="font-medium">Saldo pendiente</span>
              <span
                className={
                  saldo > 0.009 ? "font-semibold tabular-nums text-amber-700 dark:text-amber-400" : "font-semibold tabular-nums"
                }
              >
                {soles(saldo)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <Button type="button" disabled={guardando} onClick={() => void guardar()}>
          {guardando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ShoppingCart className="size-4" />
          )}
          {guardando ? "Registrando…" : "Registrar venta"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
