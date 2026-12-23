import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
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
import { Textarea } from "@/components/ui/textarea";
import {
  crearProveedor,
  listarProductos,
  listarProveedores,
  registrarCompra,
  soles,
  type Producto,
  type Proveedor,
} from "@/lib/db";

type Linea = {
  clave: string;
  productoId: string;
  cantidad: string;
  costo: string;
  seriales: string;
};

const hoyLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

const nuevaLinea = (): Linea => ({
  clave: crypto.randomUUID(),
  productoId: "",
  cantidad: "1",
  costo: "0",
  seriales: "",
});

export default function CompraForm({
  onCancelar,
  onGuardada,
}: {
  onCancelar: () => void;
  onGuardada: () => void;
}) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [proveedorId, setProveedorId] = useState("");
  const [fecha, setFecha] = useState(hoyLocal());
  const [nota, setNota] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([nuevaLinea()]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const [nuevoProv, setNuevoProv] = useState({ abierto: false, razon: "", ruc: "", telefono: "" });
  const [creandoProv, setCreandoProv] = useState(false);

  useEffect(() => {
    Promise.all([listarProductos(), listarProveedores()])
      .then(([p, pr]) => {
        setProductos(p);
        setProveedores(pr);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setCargando(false));
  }, []);

  const buscar = (id: string) => productos.find((p) => p.id === id);

  function cambiarLinea(clave: string, cambios: Partial<Linea>) {
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)));
  }

  function elegirProducto(clave: string, productoId: string) {
    const p = buscar(productoId);
    cambiarLinea(clave, {
      productoId,
      costo: p ? String(p.costo_ultimo) : "0",
      seriales: "",
    });
  }

  function validarSeriales(l: Linea) {
    return l.seriales
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const total = useMemo(
    () => lineas.reduce((suma, l) => suma + (Number(l.cantidad) || 0) * (Number(l.costo) || 0), 0),
    [lineas],
  );

  async function guardarProveedor() {
    if (!nuevoProv.razon.trim()) {
      setError("Escribe la razón social del proveedor.");
      return;
    }
    setCreandoProv(true);
    setError(null);
    try {
      const creado = await crearProveedor({
        razon_social: nuevoProv.razon,
        ruc: nuevoProv.ruc,
        telefono: nuevoProv.telefono,
      });
      setProveedores((ps) => [...ps, creado].sort((a, b) => a.razon_social.localeCompare(b.razon_social)));
      setProveedorId(creado.id);
      setNuevoProv({ abierto: false, razon: "", ruc: "", telefono: "" });
      setAviso(`Proveedor ${creado.razon_social} agregado.`);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo crear el proveedor.");
    } finally {
      setCreandoProv(false);
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!proveedorId) {
      setError("Elige el proveedor de la compra.");
      return;
    }
    const validas = lineas.filter((l) => l.productoId);
    if (validas.length === 0) {
      setError("Agrega al menos un producto a la compra.");
      return;
    }
    for (const l of validas) {
      if (!Number(l.cantidad) || Number(l.cantidad) <= 0) {
        setError("Cada línea necesita una cantidad mayor a cero.");
        return;
      }
      const p = buscar(l.productoId);
      if (p?.control_stock === "serie" && validarSeriales(l).length !== Number(l.cantidad)) {
        setError(
          `${p.nombre}: son ${l.cantidad} unidades, así que necesitas ${l.cantidad} números de serie (uno por línea).`,
        );
        return;
      }
    }

    setGuardando(true);
    try {
      const resultado = await registrarCompra({
        proveedorId,
        fecha,
        nota,
        items: validas.map((l) => {
          const p = buscar(l.productoId)!;
          return {
            producto_id: l.productoId,
            cantidad: Number(l.cantidad),
            costo_unitario: Number(l.costo) || 0,
            seriales: p.control_stock === "serie" ? validarSeriales(l) : undefined,
          };
        }),
      });
      setAviso(`Compra ${resultado.numero} registrada por ${soles(resultado.total)}.`);
      onGuardada();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo registrar la compra.");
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
    <form onSubmit={guardar} className="space-y-6">
      <Button type="button" variant="ghost" size="sm" onClick={onCancelar} className="-ml-2">
        <ArrowLeft className="size-4" /> Volver al inventario
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Registrar compra</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Al guardar sube el stock, se actualiza el último costo y se crean las unidades con número
          de serie.
        </p>
      </div>

      {(error || aviso) && (
        <div className="space-y-2">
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
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Datos de la compra</CardTitle>
          <CardDescription>¿A quién le compraste y con qué fecha entra la factura?</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Proveedor</Label>
            <div className="flex gap-2">
              <Select value={proveedorId || undefined} onValueChange={setProveedorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Elige el proveedor" />
                </SelectTrigger>
                <SelectContent>
                  {proveedores.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.razon_social}
                      {p.ruc ? ` · ${p.ruc}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Nuevo proveedor"
                onClick={() => setNuevoProv({ ...nuevoProv, abierto: !nuevoProv.abierto })}
              >
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fecha">Fecha de la compra</Label>
            <Input
              id="fecha"
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>

          {nuevoProv.abierto && (
            <div className="space-y-3 rounded-lg border bg-muted/30 p-4 sm:col-span-2">
              <p className="flex items-center gap-2 text-sm font-medium">
                <Truck className="size-4 text-muted-foreground" /> Nuevo proveedor
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="prov-razon">Razón social</Label>
                  <Input
                    id="prov-razon"
                    placeholder="Distribuidora Lima S.A.C."
                    value={nuevoProv.razon}
                    onChange={(e) => setNuevoProv({ ...nuevoProv, razon: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prov-ruc">RUC</Label>
                  <Input
                    id="prov-ruc"
                    placeholder="20512345678"
                    value={nuevoProv.ruc}
                    onChange={(e) => setNuevoProv({ ...nuevoProv, ruc: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prov-tel">Teléfono</Label>
                  <Input
                    id="prov-tel"
                    placeholder="987 654 321"
                    value={nuevoProv.telefono}
                    onChange={(e) => setNuevoProv({ ...nuevoProv, telefono: e.target.value })}
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={guardarProveedor}
                disabled={creandoProv}
              >
                {creandoProv && <Loader2 className="size-4 animate-spin" />}
                Agregar proveedor
              </Button>
            </div>
          )}

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="nota">Nota (opcional)</Label>
            <Input
              id="nota"
              placeholder="Factura F001-2451, llega en dos partes"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Productos comprados</CardTitle>
          <CardDescription>
            Los productos creados “por serie” piden el número de serie de cada unidad.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {lineas.map((l, i) => {
            const p = buscar(l.productoId);
            const necesitaSerie = p?.control_stock === "serie";
            const seriales = validarSeriales(l);
            return (
              <div key={l.clave} className="space-y-3 rounded-lg border p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Producto {i + 1}
                  </p>
                  {lineas.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Quitar producto"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setLineas((ls) => ls.filter((x) => x.clave !== l.clave))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-6">
                  <div className="space-y-1.5 sm:col-span-3">
                    <Label>Producto</Label>
                    <Select
                      value={l.productoId || undefined}
                      onValueChange={(v) => elegirProducto(l.clave, v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Elige el producto" />
                      </SelectTrigger>
                      <SelectContent>
                        {productos.map((prod) => (
                          <SelectItem key={prod.id} value={prod.id}>
                            {prod.sku} · {prod.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`cant-${l.clave}`}>Cantidad</Label>
                    <Input
                      id={`cant-${l.clave}`}
                      type="number"
                      min="1"
                      value={l.cantidad}
                      onChange={(e) => cambiarLinea(l.clave, { cantidad: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`costo-${l.clave}`}>Costo unit. (S/)</Label>
                    <Input
                      id={`costo-${l.clave}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={l.costo}
                      onChange={(e) => cambiarLinea(l.clave, { costo: e.target.value })}
                    />
                  </div>
                  <div className="flex items-end">
                    <div className="w-full rounded-md bg-muted px-3 py-2 text-right text-sm tabular-nums">
                      {soles((Number(l.cantidad) || 0) * (Number(l.costo) || 0))}
                    </div>
                  </div>
                </div>
                {necesitaSerie && p && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`ser-${l.clave}`}>Números de serie (uno por línea)</Label>
                    <Textarea
                      id={`ser-${l.clave}`}
                      rows={3}
                      className="font-mono text-xs"
                      placeholder={"5CD1234ABC\n5CD1234ABD"}
                      value={l.seriales}
                      onChange={(e) => cambiarLinea(l.clave, { seriales: e.target.value })}
                    />
                    <p
                      className={
                        seriales.length === Number(l.cantidad)
                          ? "text-xs text-teal-700 dark:text-teal-400"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {seriales.length} de {l.cantidad || 0} series escritas
                    </p>
                  </div>
                )}
              </div>
            );
          })}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLineas((ls) => [...ls, nuevaLinea()])}
          >
            <Plus className="size-4" /> Agregar otro producto
          </Button>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="mr-auto rounded-lg border bg-card px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Total de la compra</p>
          <p className="text-xl font-semibold tabular-nums">{soles(total)}</p>
        </div>
        <Button type="submit" disabled={guardando}>
          {guardando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ShoppingCart className="size-4" />
          )}
          {guardando ? "Guardando…" : "Registrar compra"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
