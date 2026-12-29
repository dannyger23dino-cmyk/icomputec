import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  AlertCircle,
  ArrowLeft,
  Check,
  History,
  Loader2,
  Save,
  SlidersHorizontal,
  Tag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  actualizarProducto,
  actualizarEstadoProducto,
  ajustarStock,
  CATEGORIAS,
  ESTADOS_UNIDAD,
  listarUnidades,
  movimientosDeProducto,
  obtenerProducto,
  soles,
  TIPOS_MOVIMIENTO,
  verFechaHora,
  type Movimiento,
  type Producto,
  type Unidad,
} from "@/lib/db";
import { cn } from "@/lib/utils";

export default function DetalleProducto({
  productoId,
  puedeEditar,
  onVolver,
  onCambio,
}: {
  productoId: string;
  puedeEditar: boolean;
  onVolver: () => void;
  onCambio: () => void;
}) {
  const [producto, setProducto] = useState<Producto | null>(null);
  const [unidades, setUnidades] = useState<Unidad[]>([]);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const [edicion, setEdicion] = useState({ nombre: "", marca: "", modelo: "", precio: "0", minimo: "0" });
  const [ajuste, setAjuste] = useState({ cantidad: "", nota: "" });

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [p, m] = await Promise.all([obtenerProducto(productoId), movimientosDeProducto(productoId)]);
      setProducto(p);
      setMovimientos(m);
      setEdicion({
        nombre: p.nombre,
        marca: p.marca ?? "",
        modelo: p.modelo ?? "",
        precio: String(p.precio_venta),
        minimo: String(p.stock_minimo),
      });
      setUnidades(p.control_stock === "serie" ? await listarUnidades(productoId) : []);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cargar el producto.");
    } finally {
      setCargando(false);
    }
  }, [productoId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardarDatos(e: React.FormEvent) {
    e.preventDefault();
    setOcupado("datos");
    setError(null);
    setAviso(null);
    try {
      await actualizarProducto(productoId, {
        nombre: edicion.nombre.trim(),
        marca: edicion.marca.trim(),
        modelo: edicion.modelo.trim(),
        precio_venta: Number(edicion.precio) || 0,
        stock_minimo: Number(edicion.minimo) || 0,
      });
      setAviso("Datos del producto actualizados.");
      await cargar();
      onCambio();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo guardar el producto.");
    } finally {
      setOcupado(null);
    }
  }

  async function ajustar(e: React.FormEvent) {
    e.preventDefault();
    const cantidad = Number(ajuste.cantidad);
    if (!cantidad) {
      setError("Escribe cuántas unidades entran o salen (puede ser negativo).");
      return;
    }
    setOcupado("ajuste");
    setError(null);
    setAviso(null);
    try {
      await ajustarStock(productoId, cantidad, ajuste.nota);
      setAjuste({ cantidad: "", nota: "" });
      setAviso("Stock ajustado. El movimiento quedó en el kardex.");
      await cargar();
      onCambio();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo ajustar el stock.");
    } finally {
      setOcupado(null);
    }
  }

  async function cambiarEstadoCatalogo(activo: boolean) {
    setOcupado("estado");
    setError(null);
    setAviso(null);
    try {
      await actualizarEstadoProducto(productoId, activo);
      await cargar();
      onCambio();
      setAviso(
        activo
          ? "Producto reactivado y disponible en inventario, ventas y guías."
          : "Producto retirado del catálogo. Se conservaron su stock y su historial.",
      );
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo actualizar el catálogo.");
    } finally {
      setOcupado(null);
    }
  }

  if (cargando) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Cargando producto…
      </div>
    );
  }

  if (!producto) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver
        </Button>
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error ?? "No se encontró el producto."}
        </div>
      </div>
    );
  }

  const bajo = producto.stock_actual <= producto.stock_minimo;
  const categoria =
    CATEGORIAS.find((c) => c.valor === producto.categoria)?.etiqueta ?? producto.categoria;

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
        <ArrowLeft className="size-4" /> Inventario
      </Button>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{producto.nombre}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="font-mono">{producto.sku}</span>
            <Badge variant="outline" className="font-normal">
              <Tag className="mr-1 size-3" />
              {categoria}
            </Badge>
            <Badge variant="outline" className={producto.activo ? "" : "text-muted-foreground"}>
              {producto.activo ? "Activo" : "Retirado"}
            </Badge>
            <span>
              {producto.control_stock === "serie" ? "Control por serie" : "Control por cantidad"}
            </span>
          </p>
        </div>
        {bajo && (
          <Badge className="border-destructive/30 bg-destructive/10 font-medium text-destructive">
            Bajo mínimo: quedan {producto.stock_actual} {producto.unidad}
          </Badge>
        )}
      </div>

      {(error || aviso) && (
        <div
          className={cn(
            "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
            error
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-teal-600/30 bg-teal-600/10 text-teal-800 dark:text-teal-300",
          )}
        >
          {error ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <Check className="mt-0.5 size-4 shrink-0" />
          )}
          <span className="leading-snug">{error ?? aviso}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            etiqueta: "Stock actual",
            valor: `${producto.stock_actual} ${producto.unidad}`,
            detalle: bajo ? "Por debajo del mínimo" : "Disponible",
            alerta: bajo,
          },
          {
            etiqueta: "Stock mínimo",
            valor: `${producto.stock_minimo}`,
            detalle: "Umbral de reposición",
          },
          { etiqueta: "Último costo", valor: soles(producto.costo_ultimo), detalle: "Por unidad" },
          { etiqueta: "Precio de venta", valor: soles(producto.precio_venta), detalle: "Por unidad" },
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

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden py-0">
            <CardHeader className="pt-6">
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="size-4 text-muted-foreground" /> Kardex
              </CardTitle>
              <CardDescription>
                Todo lo que entró y salió de este producto, con la guía o compra que lo movió.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0 pb-0">
              {movimientos.length === 0 ? (
                <p className="px-6 pb-6 text-sm text-muted-foreground">
                  Sin movimientos. Registra una compra para que entre stock.
                </p>
              ) : (
                <>
                  <div className="hidden overflow-x-auto sm:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Fecha</TableHead>
                          <TableHead>Movimiento</TableHead>
                          <TableHead className="text-right">Cantidad</TableHead>
                          <TableHead>Origen</TableHead>
                          <TableHead>Usuario</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {movimientos.map((m) => (
                          <TableRow key={m.id}>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {verFechaHora(m.creado_en)}
                            </TableCell>
                            <TableCell>
                              <span className="text-sm font-medium">
                                {TIPOS_MOVIMIENTO[m.tipo]}
                              </span>
                              {m.nota && (
                                <p className="text-xs text-muted-foreground">{m.nota}</p>
                              )}
                            </TableCell>
                            <TableCell
                              className={cn(
                                "text-right font-medium tabular-nums",
                                m.cantidad < 0 ? "text-destructive" : "text-teal-700 dark:text-teal-400",
                              )}
                            >
                              {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {m.referencia_tipo === "orden"
                                ? "Guía"
                                : m.referencia_tipo === "compra"
                                  ? "Compra"
                                  : m.referencia_tipo === "venta"
                                    ? "Venta"
                                    : "Manual"}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {m.perfiles?.nombre_completo ?? "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="space-y-2 px-4 pb-4 sm:hidden">
                    {movimientos.map((m) => (
                      <div key={m.id} className="rounded-md border p-3 text-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium">{TIPOS_MOVIMIENTO[m.tipo]}</p>
                            <p className="text-xs text-muted-foreground">
                              {verFechaHora(m.creado_en)}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "font-semibold tabular-nums",
                              m.cantidad < 0 ? "text-destructive" : "text-teal-700 dark:text-teal-400",
                            )}
                          >
                            {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                          </span>
                        </div>
                        {m.nota && (
                          <p className="mt-1 text-xs text-muted-foreground">{m.nota}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {producto.control_stock === "serie" && (
            <Card className="overflow-hidden py-0">
              <CardHeader className="pt-6">
                <CardTitle className="text-base">Unidades por serie</CardTitle>
                <CardDescription>
                  Cada fila es un equipo físico. Una laptop vendida o en garantía se ve aquí.
                </CardDescription>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                {unidades.length === 0 ? (
                  <p className="px-6 pb-6 text-sm text-muted-foreground">
                    Todavía no hay unidades registradas. Se crean al registrar una compra con sus
                    números de serie.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Número de serie</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="text-right">Costo</TableHead>
                          <TableHead>Ingreso</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {unidades.map((u) => (
                          <TableRow key={u.id}>
                            <TableCell className="font-mono text-xs">{u.numero_serie}</TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "font-normal",
                                  u.estado === "disponible" &&
                                    "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
                                  u.estado !== "disponible" && "text-muted-foreground",
                                )}
                              >
                                {ESTADOS_UNIDAD[u.estado]}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right text-sm tabular-nums">
                              {soles(u.costo_unitario)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {verFechaHora(u.fecha_ingreso)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Datos del producto</CardTitle>
              <CardDescription>
                {puedeEditar
                  ? "Cambia precio o nombre sin tocar el stock."
                  : "Solo lectura: tu rol no edita el catálogo."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={guardarDatos} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="p-nombre">Nombre</Label>
                  <Input
                    id="p-nombre"
                    value={edicion.nombre}
                    onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })}
                    disabled={!puedeEditar}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-marca">Marca</Label>
                    <Input
                      id="p-marca"
                      value={edicion.marca}
                      onChange={(e) => setEdicion({ ...edicion, marca: e.target.value })}
                      disabled={!puedeEditar}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-modelo">Modelo</Label>
                    <Input
                      id="p-modelo"
                      value={edicion.modelo}
                      onChange={(e) => setEdicion({ ...edicion, modelo: e.target.value })}
                      disabled={!puedeEditar}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="p-precio">Precio venta (S/)</Label>
                    <Input
                      id="p-precio"
                      type="number"
                      min="0"
                      step="0.01"
                      value={edicion.precio}
                      onChange={(e) => setEdicion({ ...edicion, precio: e.target.value })}
                      disabled={!puedeEditar}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-minimo">Stock mínimo</Label>
                    <Input
                      id="p-minimo"
                      type="number"
                      min="0"
                      value={edicion.minimo}
                      onChange={(e) => setEdicion({ ...edicion, minimo: e.target.value })}
                      disabled={!puedeEditar}
                    />
                  </div>
                </div>
                {puedeEditar && (
                  <Button type="submit" className="w-full" disabled={ocupado === "datos"}>
                    {ocupado === "datos" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Guardar datos
                  </Button>
                )}
              </form>
            </CardContent>
          </Card>

          {puedeEditar && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <SlidersHorizontal className="size-4 text-muted-foreground" /> Ajustar stock
                </CardTitle>
                <CardDescription>
                  Para conteo físico o merma. Las compras y reparaciones mueven el stock solas.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={ajustar} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cantidad">Unidades (usa negativo para restar)</Label>
                    <Input
                      id="cantidad"
                      type="number"
                      placeholder="Ej. 3 o -1"
                      value={ajuste.cantidad}
                      onChange={(e) => setAjuste({ ...ajuste, cantidad: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="nota">Motivo</Label>
                    <Textarea
                      id="nota"
                      rows={2}
                      placeholder="Conteo físico de fin de mes"
                      value={ajuste.nota}
                      onChange={(e) => setAjuste({ ...ajuste, nota: e.target.value })}
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    className="w-full"
                    disabled={ocupado === "ajuste"}
                  >
                    {ocupado === "ajuste" && <Loader2 className="size-4 animate-spin" />}
                    Registrar ajuste
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {puedeEditar && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Archive className="size-4 text-muted-foreground" />
                  {producto.activo ? "Retirar del catálogo" : "Producto retirado"}
                </CardTitle>
                <CardDescription>
                  {producto.activo
                    ? "Ya no se ofrecerá en ventas ni en las guías. El stock y el historial se conservan."
                    : "Este producto está oculto de las listas activas. Puedes volver a habilitarlo."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {producto.activo ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        type="button"
                        variant="destructive"
                        className="w-full"
                        disabled={ocupado !== null}
                      >
                        Retirar producto
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>¿Retirar {producto.nombre} del catálogo?</AlertDialogTitle>
                        <AlertDialogDescription>
                          No se borrarán el stock ni el historial. El producto dejará de aparecer
                          en inventario activo, ventas y guías; podrás reactivarlo desde el filtro
                          “Retirados”.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          variant="destructive"
                          onClick={() => void cambiarEstadoCatalogo(false)}
                        >
                          Retirar del catálogo
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={ocupado !== null}
                    onClick={() => void cambiarEstadoCatalogo(true)}
                  >
                    {ocupado === "estado" && <Loader2 className="size-4 animate-spin" />}
                    Reactivar producto
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
