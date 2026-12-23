import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, FileText, Loader2, Plus, Trash2 } from "lucide-react";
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
  listarProductos,
  listarServicios,
  registrarCotizacion,
  soles,
  type ClienteEncontrado,
  type Producto,
  type Servicio,
} from "@/lib/db";
import BuscadorCliente from "@/screens/BuscadorCliente";

type TipoItem = "producto" | "servicio" | "manual";

type Item = {
  clave: string;
  tipo: TipoItem;
  productoId: string;
  servicioId: string;
  descripcion: string;
  cantidad: string;
  precio: string;
};

type Opcion = {
  clave: string;
  nombre: string;
  descripcion: string;
  items: Item[];
};

const nuevoItem = (tipo: TipoItem = "servicio"): Item => ({
  clave: crypto.randomUUID(),
  tipo,
  productoId: "",
  servicioId: "",
  descripcion: "",
  cantidad: "1",
  precio: "0",
});

const letra = (i: number) => String.fromCharCode(65 + (i % 26));

const nuevaOpcion = (i: number): Opcion => ({
  clave: crypto.randomUUID(),
  nombre: `Opción ${letra(i)}`,
  descripcion: "",
  items: [nuevoItem()],
});

function enDias(dias: number) {
  const d = new Date(Date.now() + dias * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

export default function CotizacionForm({
  onCancelar,
  onCreada,
}: {
  onCancelar: () => void;
  onCreada: () => void;
}) {
  const [cliente, setCliente] = useState<ClienteEncontrado | null>(null);
  const [opciones, setOpciones] = useState<Opcion[]>([nuevaOpcion(0)]);
  const [validezHasta, setValidezHasta] = useState(enDias(15));
  const [notas, setNotas] = useState("");
  const [productos, setProductos] = useState<Producto[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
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

  function cambiarOpcion(clave: string, cambios: Partial<Opcion>) {
    setOpciones((ops) => ops.map((o) => (o.clave === clave ? { ...o, ...cambios } : o)));
  }

  function cambiarItem(opcionClave: string, itemClave: string, cambios: Partial<Item>) {
    setOpciones((ops) =>
      ops.map((o) =>
        o.clave === opcionClave
          ? { ...o, items: o.items.map((it) => (it.clave === itemClave ? { ...it, ...cambios } : it)) }
          : o,
      ),
    );
  }

  function quitarItem(opcionClave: string, itemClave: string) {
    setOpciones((ops) =>
      ops.map((o) =>
        o.clave === opcionClave
          ? { ...o, items: o.items.filter((it) => it.clave !== itemClave) }
          : o,
      ),
    );
  }

  function cambiarTipo(opcionClave: string, item: Item, tipo: TipoItem) {
    cambiarItem(opcionClave, item.clave, {
      tipo,
      productoId: "",
      servicioId: "",
      descripcion: "",
      cantidad: "1",
      precio: "0",
    });
  }

  function elegirProducto(opcionClave: string, itemClave: string, productoId: string) {
    const p = productos.find((x) => x.id === productoId);
    cambiarItem(opcionClave, itemClave, {
      productoId,
      servicioId: "",
      precio: p ? String(p.precio_venta) : "0",
    });
  }

  function elegirServicio(opcionClave: string, itemClave: string, servicioId: string) {
    const s = servicios.find((x) => x.id === servicioId);
    cambiarItem(opcionClave, itemClave, {
      servicioId,
      productoId: "",
      precio: s ? String(s.precio_base) : "0",
    });
  }

  function descripcionItem(it: Item) {
    if (it.tipo === "producto") return productos.find((p) => p.id === it.productoId)?.nombre ?? "";
    if (it.tipo === "servicio") return servicios.find((s) => s.id === it.servicioId)?.nombre ?? "";
    return it.descripcion.trim();
  }

  const totalOpcion = (op: Opcion) =>
    op.items.reduce((s, it) => s + (Number(it.cantidad) || 0) * (Number(it.precio) || 0), 0);

  const total = useMemo(
    () => opciones.reduce((maximo, op) => Math.max(maximo, totalOpcion(op)), 0),
    [opciones],
  );

  async function guardar() {
    setError(null);

    if (!cliente) {
      setError("Busca o crea al cliente antes de guardar la cotización.");
      return;
    }

    const validas = opciones
      .map((op) => ({
        ...op,
        items: op.items.filter((it) => descripcionItem(it) !== ""),
      }))
      .filter((op) => op.items.length > 0);

    if (validas.length === 0) {
      setError("Cada opción necesita al menos un ítem con su descripción.");
      return;
    }

    for (const op of validas) {
      for (const it of op.items) {
        if (!Number(it.cantidad) || Number(it.cantidad) <= 0) {
          setError(`“${op.nombre}”: todas las líneas necesitan cantidad mayor a cero.`);
          return;
        }
        if (Number(it.precio) < 0) {
          setError("El precio no puede ser negativo.");
          return;
        }
      }
    }

    setGuardando(true);
    try {
      await registrarCotizacion({
        clienteId: cliente.id,
        validezHasta,
        notas,
        opciones: validas.map((op) => ({
          nombre: op.nombre.trim() || "Opción",
          descripcion: op.descripcion,
          items: op.items.map((it) => ({
            tipo: it.tipo,
            producto_id: it.tipo === "producto" ? it.productoId : null,
            servicio_id: it.tipo === "servicio" ? it.servicioId : null,
            descripcion: descripcionItem(it),
            cantidad: Number(it.cantidad),
            precio_unitario: Number(it.precio) || 0,
          })),
        })),
      });
      onCreada();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo guardar la cotización.");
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
        <ArrowLeft className="size-4" /> Volver a cotizaciones
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nueva cotización</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Arma dos o tres opciones para el mismo trabajo. El cliente elige una y tú marcas la
          cotización como aceptada.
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
          <CardDescription>La cotización queda a nombre de un cliente registrado.</CardDescription>
        </CardHeader>
        <CardContent>
          <BuscadorCliente valor={cliente} onCambio={setCliente} />
        </CardContent>
      </Card>

      {opciones.map((op) => (
        <Card key={op.clave}>
          <CardHeader>
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <div className="max-w-xs space-y-1">
                  <Label htmlFor={`op-${op.clave}`}>Nombre de la opción</Label>
                  <Input
                    id={`op-${op.clave}`}
                    className="h-8 font-semibold"
                    value={op.nombre}
                    onChange={(e) => cambiarOpcion(op.clave, { nombre: e.target.value })}
                  />
                </div>
                <CardDescription>
                  Describe en qué se diferencia de las otras opciones.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold tabular-nums">
                  {soles(totalOpcion(op))}
                </span>
                {opciones.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Quitar opción"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => setOpciones((ops) => ops.filter((x) => x.clave !== op.clave))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              placeholder="Ej.: cambio de pantalla original con garantía de 90 días"
              value={op.descripcion}
              onChange={(e) => cambiarOpcion(op.clave, { descripcion: e.target.value })}
            />

            {op.items.map((it) => (
              <div key={it.clave} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-12">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Tipo</Label>
                  <Select
                    value={it.tipo}
                    onValueChange={(v) => cambiarTipo(op.clave, it, v as TipoItem)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="servicio">Servicio</SelectItem>
                      <SelectItem value="producto">Producto</SelectItem>
                      <SelectItem value="manual">Manual</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {it.tipo === "producto" && (
                  <div className="space-y-1.5 sm:col-span-4">
                    <Label>Producto</Label>
                    <Select
                      value={it.productoId || undefined}
                      onValueChange={(v) => elegirProducto(op.clave, it.clave, v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Elige el producto" />
                      </SelectTrigger>
                      <SelectContent>
                        {productos.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {it.tipo === "servicio" && (
                  <div className="space-y-1.5 sm:col-span-4">
                    <Label>Servicio</Label>
                    <Select
                      value={it.servicioId || undefined}
                      onValueChange={(v) => elegirServicio(op.clave, it.clave, v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Elige el servicio" />
                      </SelectTrigger>
                      <SelectContent>
                        {servicios.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.nombre}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {it.tipo === "manual" && (
                  <div className="space-y-1.5 sm:col-span-4">
                    <Label>Descripción</Label>
                    <Input
                      placeholder="Repuesto genérico, traslado, etc."
                      value={it.descripcion}
                      onChange={(e) =>
                        cambiarItem(op.clave, it.clave, { descripcion: e.target.value })
                      }
                    />
                  </div>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Cantidad</Label>
                  <Input
                    type="number"
                    min="1"
                    value={it.cantidad}
                    onChange={(e) => cambiarItem(op.clave, it.clave, { cantidad: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Precio (S/)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={it.precio}
                    onChange={(e) => cambiarItem(op.clave, it.clave, { precio: e.target.value })}
                  />
                </div>
                <div className="flex items-end justify-between gap-2 sm:col-span-2">
                  <span className="text-sm tabular-nums text-muted-foreground">
                    {soles((Number(it.cantidad) || 0) * (Number(it.precio) || 0))}
                  </span>
                  {op.items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Quitar ítem"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      onClick={() => quitarItem(op.clave, it.clave)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setOpciones((ops) =>
                  ops.map((o) =>
                    o.clave === op.clave ? { ...o, items: [...o.items, nuevoItem()] } : o,
                  ),
                )
              }
            >
              <Plus className="size-4" /> Agregar ítem
            </Button>
          </CardContent>
        </Card>
      ))}

      <Button
        type="button"
        variant="outline"
        onClick={() => setOpciones((ops) => [...ops, nuevaOpcion(ops.length)])}
      >
        <Plus className="size-4" /> Agregar otra opción
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Condiciones</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="validez">Válida hasta</Label>
            <Input
              id="validez"
              type="date"
              value={validezHasta}
              onChange={(e) => setValidezHasta(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="notas">Notas (opcional)</Label>
            <Textarea
              id="notas"
              rows={2}
              placeholder="Los precios incluyen IGV. La garantía cubre solo el repuesto cambiado."
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="mr-auto rounded-lg border bg-card px-4 py-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            La opción más cara vale
          </p>
          <p className="text-xl font-semibold tabular-nums">{soles(total)}</p>
        </div>
        <Button type="button" disabled={guardando} onClick={() => void guardar()}>
          {guardando ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />}
          {guardando ? "Guardando…" : "Guardar cotización"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
