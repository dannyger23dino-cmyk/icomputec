import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardList,
  Download,
  Loader2,
  MonitorSmartphone,
  Phone,
  Plus,
  Printer,
  QrCode,
  Save,
  Trash2,
  User,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import CobroGuia from "@/components/cobro-guia";
import CobroRepuesto from "@/components/cobro-repuesto";
import { HojaTicketDiagnostico } from "@/components/hojas-impresion";
import { EtiquetaImpresion } from "@/components/qr-equipo";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { puedeEditarDiagnostico, puedeVerCaja, type Perfil } from "@/lib/auth";
import {
  CARACTERISTICAS_EQUIPO,
  archivoDiagnostico,
  construirDiagnostico,
  pdfDiagnostico,
} from "@/lib/documentos";
import { useImpresion } from "@/lib/imprimir";
import { descargarPdf, type TamanoPdf } from "@/lib/pdf";
import {
  agregarRepuesto,
  cambiarEstado,
  ESTADOS,
  estadoInfo,
  guardarDiagnostico,
  listarHistorial,
  listarProductos,
  nombreMetodo,
  obtenerOrden,
  obtenerVenta,
  quitarRepuesto,
  repuestosDeOrden,
  soles,
  tipoEquipo,
  verFecha,
  verFechaHora,
  ventaDeOrden,
  type EstadoOrden,
  type OrdenDetalle,
  type Pago,
  type PasoHistorial,
  type Producto,
  type RepuestoOrden,
  type VentaResumen,
} from "@/lib/db";
import { cn } from "@/lib/utils";

const CARACTERISTICAS = CARACTERISTICAS_EQUIPO;

export default function DetalleGuia({
  ordenId,
  perfil,
  onVolver,
  onAbrirEquipo,
}: {
  ordenId: string;
  perfil: Perfil | null;
  onVolver: () => void;
  onAbrirEquipo?: (token: string) => void;
}) {
  const [orden, setOrden] = useState<OrdenDetalle | null>(null);
  const [historial, setHistorial] = useState<PasoHistorial[]>([]);
  const [repuestos, setRepuestos] = useState<RepuestoOrden[]>([]);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [nuevoRep, setNuevoRep] = useState({ productoId: "", cantidad: "1" });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nuevoEstado, setNuevoEstado] = useState<EstadoOrden | "">("");
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pagosGuia, setPagosGuia] = useState<{ venta: VentaResumen; pagos: Pago[] } | null>(null);
  const [revisandoPagos, setRevisandoPagos] = useState(false);
  const [confirmoDevolucion, setConfirmoDevolucion] = useState(false);

  const [diag, setDiag] = useState({ encontrados: "", solucion: "", precio: "0", garantia: "30" });
  const { hoja, imprimir } = useImpresion();

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [o, h, r] = await Promise.all([
        obtenerOrden(ordenId),
        listarHistorial(ordenId),
        repuestosDeOrden(ordenId),
      ]);
      setOrden(o);
      setHistorial(h);
      setRepuestos(r);
      setDiag({
        encontrados: o.defectos_encontrados ?? "",
        solucion: o.solucion ?? "",
        precio: String(o.precio_servicio),
        garantia: String(o.garantia_dias),
      });
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cargar la guía.");
    } finally {
      setCargando(false);
    }
  }, [ordenId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    listarProductos()
      .then(setProductos)
      .catch(() => setProductos([]));
  }, []);

  const puedeVerPagos = puedeVerCaja(perfil?.rol);
  const cerrando = nuevoEstado === "cancelado" || nuevoEstado === "no_reparable";

  useEffect(() => {
    setConfirmoDevolucion(false);
    if (!cerrando || !puedeVerPagos) {
      setPagosGuia(null);
      return;
    }
    let vigente = true;
    setRevisandoPagos(true);
    (async () => {
      try {
        const venta = await ventaDeOrden(ordenId);
        const detalle = venta ? await obtenerVenta(venta.id) : null;
        if (vigente) setPagosGuia(venta && detalle ? { venta, pagos: detalle.pagos } : null);
      } catch {
        if (vigente) setPagosGuia(null);
      } finally {
        if (vigente) setRevisandoPagos(false);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [cerrando, puedeVerPagos, ordenId]);

  async function moverEstado() {
    if (!nuevoEstado) return;
    setOcupado("estado");
    setError(null);
    try {
      await cambiarEstado(ordenId, nuevoEstado, comentario);
      setComentario("");
      setNuevoEstado("");
      setAviso("Estado actualizado. El paso quedó en la línea de tiempo.");
      await cargar();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cambiar el estado.");
    } finally {
      setOcupado(null);
    }
  }

  async function sumarRepuesto(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    const producto = productos.find((p) => p.id === nuevoRep.productoId);
    const cantidad = Number(nuevoRep.cantidad);
    if (!producto) {
      setError("Elige el repuesto que se usó.");
      return;
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      setError("La cantidad del repuesto debe ser un número entero mayor a cero.");
      return;
    }

    setOcupado("repuesto");
    try {
      await agregarRepuesto(ordenId, producto, cantidad);
      setNuevoRep({ productoId: "", cantidad: "1" });
      setAviso(`${cantidad} × ${producto.nombre} descontado del inventario.`);
      await cargar();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo agregar el repuesto.");
    } finally {
      setOcupado(null);
    }
  }

  async function sacarRepuesto(item: RepuestoOrden) {
    setOcupado(item.id);
    setError(null);
    setAviso(null);
    try {
      await quitarRepuesto(item.id);
      setAviso(`Repuesto devuelto al inventario: ${item.productos?.nombre ?? "repuesto"}.`);
      await cargar();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo quitar el repuesto.");
    } finally {
      setOcupado(null);
    }
  }

  async function guardarDiag(e: React.FormEvent) {
    e.preventDefault();
    setOcupado("diag");
    setError(null);
    try {
      await guardarDiagnostico({
        ordenId,
        encontrados: diag.encontrados,
        solucion: diag.solucion,
        precio: Number(diag.precio) || 0,
        garantia: Number(diag.garantia) || 0,
      });
      setAviso("Diagnóstico guardado.");
      await cargar();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo guardar el diagnóstico.");
    } finally {
      setOcupado(null);
    }
  }

  if (cargando) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Cargando guía…
      </div>
    );
  }

  if (!orden) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver
        </Button>
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error ?? "No se encontró la guía."}
        </div>
      </div>
    );
  }

  const info = estadoInfo(orden.estado);
  const eq = orden.equipos;
  const cli = eq?.clientes ?? null;
  const puedeDiagnosticar = puedeEditarDiagnostico(perfil?.rol);
  const repuestosPorCobrar = repuestos.filter((r) => !r.venta_id);
  const totalRepuestos = repuestos.reduce((s, r) => s + r.cantidad * r.precio_unitario, 0);
  const totalRepuestosPorCobrar = repuestosPorCobrar.reduce(
    (s, r) => s + r.cantidad * r.precio_unitario,
    0,
  );
  const totalRepuestosCobrados = totalRepuestos - totalRepuestosPorCobrar;
  const totalCobrar = Number(orden.precio_servicio) + totalRepuestosPorCobrar;
  const pagosDevueltos = pagosGuia?.pagos ?? [];
  const hayPagos = pagosDevueltos.length > 0;
  const totalDevuelto = pagosDevueltos.reduce((s, p) => s + Number(p.monto), 0);
  const saldoPendiente = pagosGuia ? Number(pagosGuia.venta.saldo) : 0;

  const datosDiagnostico = construirDiagnostico(orden, {
    encontrados: diag.encontrados,
    solucion: diag.solucion,
    precio: Number(diag.precio) || 0,
    garantia: Number(diag.garantia) || 0,
    repuestos,
  });

  function bajarDiagnostico(formato: TamanoPdf) {
    try {
      descargarPdf(
        pdfDiagnostico(datosDiagnostico, formato),
        archivoDiagnostico(datosDiagnostico, formato),
      );
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo generar el PDF.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver
        </Button>
        <Badge variant="outline" className={cn("font-medium", info.clase)}>
          <span className={cn("mr-1.5 size-1.5 rounded-full", info.punto)} />
          {info.etiqueta}
        </Badge>
        {orden.estado === "entregado" && orden.fecha_entrega && (
          <span className="text-xs text-muted-foreground">
            Entregado el {verFechaHora(orden.fecha_entrega)}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-2xl font-semibold tracking-tight">{orden.numero}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {orden.servicios?.nombre ?? "Servicio sin especificar"} · ingresó el{" "}
            {verFechaHora(orden.fecha_ingreso)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Precio del servicio</p>
          <p className="text-xl font-semibold tabular-nums">{soles(orden.precio_servicio)}</p>
        </div>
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

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Columna izquierda */}
        <div className="space-y-6 lg:col-span-2">
          <div className="grid gap-6 sm:grid-cols-2">
            <Card className="gap-4 py-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <User className="size-4 text-muted-foreground" /> Cliente
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-medium">{cli?.nombre ?? "—"}</p>
                <p className="text-muted-foreground">{cli?.numero_documento ?? "—"}</p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Phone className="size-3.5" />
                  {cli?.telefono ?? "Sin teléfono"}
                </p>
              </CardContent>
            </Card>

            <Card className="gap-4 py-5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <MonitorSmartphone className="size-4 text-muted-foreground" /> Equipo
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="font-mono text-xs text-muted-foreground">{eq?.codigo ?? "—"}</p>
                <p className="font-medium">{eq ? (tipoEquipo[eq.tipo] ?? eq.tipo) : "—"}</p>
                <p className="text-muted-foreground">
                  {[eq?.marca, eq?.modelo].filter(Boolean).join(" ") || "Sin marca ni modelo"}
                </p>
                <p className="text-muted-foreground">
                  Serie: {eq?.numero_serie ?? "no registrada"}
                </p>
                {eq && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onAbrirEquipo?.(eq.qr_token)}
                    >
                      <QrCode className="size-3.5" /> Ficha y QR
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => imprimir("etiqueta")}>
                      <Printer className="size-3.5" /> Etiqueta
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Características al ingreso</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {CARACTERISTICAS.map((c) => (
                  <div key={c.campo} className="flex justify-between gap-4 border-b pb-2 text-sm last:border-0">
                    <dt className="text-muted-foreground">{c.etiqueta}</dt>
                    <dd className="text-right font-medium">
                      {(orden[c.campo] as string | null) || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Lo que reporta el cliente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Defectos reportados
                </p>
                <p className="whitespace-pre-line leading-relaxed">
                  {orden.defectos_reportados || "Sin registrar."}
                </p>
              </div>
              <Separator />
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Observaciones
                </p>
                <p className="whitespace-pre-line leading-relaxed">
                  {orden.observaciones || "Sin registrar."}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Diagnóstico y solución</CardTitle>
              <CardDescription>
                {puedeDiagnosticar
                  ? "Lo completa el técnico cuando termina de revisar el equipo."
                  : "Solo lectura: tu rol no edita el diagnóstico."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={guardarDiag} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="encontrados">Defectos encontrados</Label>
                  <Textarea
                    id="encontrados"
                    rows={3}
                    value={diag.encontrados}
                    onChange={(e) => setDiag({ ...diag, encontrados: e.target.value })}
                    disabled={!puedeDiagnosticar}
                    placeholder="Pasta térmica seca, ventilador obstruido…"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="solucion">Solución aplicada</Label>
                  <Textarea
                    id="solucion"
                    rows={3}
                    value={diag.solucion}
                    onChange={(e) => setDiag({ ...diag, solucion: e.target.value })}
                    disabled={!puedeDiagnosticar}
                    placeholder="Limpieza completa y cambio de pasta térmica."
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="precio">Precio final (S/)</Label>
                    <Input
                      id="precio"
                      type="number"
                      min="0"
                      step="0.01"
                      value={diag.precio}
                      onChange={(e) => setDiag({ ...diag, precio: e.target.value })}
                      disabled={!puedeDiagnosticar}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="garantia">Garantía (días)</Label>
                    <Input
                      id="garantia"
                      type="number"
                      min="0"
                      value={diag.garantia}
                      onChange={(e) => setDiag({ ...diag, garantia: e.target.value })}
                      disabled={!puedeDiagnosticar}
                    />
                  </div>
                </div>
                {puedeDiagnosticar && (
                  <Button type="submit" disabled={ocupado === "diag"}>
                    {ocupado === "diag" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Guardar diagnóstico
                  </Button>
                )}
              </form>

              <Separator className="my-5" />
              <div className="space-y-2">
                <div>
                  <p className="text-sm font-medium">Imprimir o descargar el diagnóstico</p>
                  <p className="text-xs text-muted-foreground">
                    La impresión sale en formato ticketera (80 mm) con técnico encargado y firma.
                    Usa lo escrito arriba; guarda primero si quieres conservar los cambios.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => imprimir("diagnostico-ticket")}
                  >
                    <Printer className="size-3.5" /> Imprimir ticketera
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => bajarDiagnostico("A4")}>
                    <Download className="size-3.5" /> PDF A4
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => bajarDiagnostico("A6")}>
                    <Download className="size-3.5" /> PDF A6
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Wrench className="size-4 text-muted-foreground" /> Repuestos usados
              </CardTitle>
              <CardDescription>
                El stock se descuenta una sola vez al agregar cada repuesto. Puedes cobrarlo aquí
                por separado o dejarlo para el cierre; los ya cobrados no se vuelven a sumar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {repuestos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Todavía no se usó ningún repuesto de inventario en esta guía.
                </p>
              ) : (
                <ul className="divide-y text-sm">
                  {repuestos.map((r) => (
                    <li key={r.id} className="space-y-2 py-2">
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-medium">
                              {r.cantidad} × {r.productos?.nombre ?? "Repuesto"}
                            </p>
                            {!r.venta_id && (
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                              >
                                Pendiente de cobro
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            <span className="font-mono">{r.productos?.sku ?? "—"}</span> ·{" "}
                            {soles(r.precio_unitario)} c/u
                          </p>
                        </div>
                        <span className="tabular-nums font-medium">
                          {soles(r.cantidad * r.precio_unitario)}
                        </span>
                        {!r.venta_id && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Quitar repuesto"
                            className="size-7 text-muted-foreground hover:text-destructive"
                            onClick={() => void sacarRepuesto(r)}
                            disabled={ocupado === r.id}
                          >
                            {ocupado === r.id ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="size-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                      <CobroRepuesto item={r} perfil={perfil} onCobrado={cargar} />
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold">Agregar otro repuesto</p>
                  <p className="text-xs text-muted-foreground">
                    Elige un producto del inventario y añádelo a la guía. Repite para agregar más
                    repuestos; cada adición descuenta su stock una sola vez.
                  </p>
                </div>
                <form onSubmit={sumarRepuesto} className="flex flex-wrap items-end gap-2">
                  <div className="min-w-48 flex-1 space-y-1.5">
                    <Label htmlFor="rep-producto">Repuesto de inventario</Label>
                    <Select
                      value={nuevoRep.productoId || undefined}
                      onValueChange={(v) => setNuevoRep({ ...nuevoRep, productoId: v })}
                    >
                      <SelectTrigger id="rep-producto">
                        <SelectValue placeholder="Elige del inventario" />
                      </SelectTrigger>
                      <SelectContent>
                        {productos.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.sku} · {p.nombre} ({p.stock_actual} {p.unidad})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24 space-y-1.5">
                    <Label htmlFor="rep-cantidad">Cantidad</Label>
                    <Input
                      id="rep-cantidad"
                      type="number"
                      min="1"
                      step="1"
                      value={nuevoRep.cantidad}
                      onChange={(e) => setNuevoRep({ ...nuevoRep, cantidad: e.target.value })}
                    />
                  </div>
                  <Button type="submit" variant="outline" disabled={ocupado === "repuesto"}>
                    {ocupado === "repuesto" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Plus className="size-4" />
                    )}
                    Añadir a la guía
                  </Button>
                </form>
                {productos.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No hay productos en inventario. Créalos en el módulo Inventario.
                  </p>
                )}
              </div>

              <Separator />
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Mano de obra</span>
                  <span className="tabular-nums">{soles(orden.precio_servicio)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Repuestos</span>
                  <span className="tabular-nums">{soles(totalRepuestos)}</span>
                </div>
                {totalRepuestosCobrados > 0.009 && (
                  <div className="flex justify-between gap-3 text-teal-700 dark:text-teal-300">
                    <span>Ya cobrados por separado</span>
                    <span className="tabular-nums">{soles(totalRepuestosCobrados)}</span>
                  </div>
                )}
                {repuestos.length > 0 && (
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Por cobrar al cierre</span>
                    <span className="tabular-nums">{soles(totalRepuestosPorCobrar)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold">
                  <span>Total a cobrar</span>
                  <span className="tabular-nums">{soles(totalCobrar)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <CobroGuia orden={orden} repuestos={repuestos} perfil={perfil} onCambio={cargar} />
        </div>

        {/* Columna derecha */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Datos de la guía</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Fila etiqueta="Técnico" valor={orden.perfiles?.nombre_completo ?? "Sin asignar"} />
              <Fila etiqueta="Regreso previsto" valor={verFecha(orden.fecha_compromiso)} />
              {orden.motivo_reingreso && orden.motivo_reingreso !== "nuevo" && (
                <Fila
                  etiqueta="Reingreso"
                  valor={
                    `${
                      orden.motivo_reingreso === "garantia" ? "Por garantía" : "Mismo problema"
                    }${orden.orden_origen?.numero ? ` · ${orden.orden_origen.numero}` : ""}`
                  }
                />
              )}
              <Fila etiqueta="Garantía" valor={`${orden.garantia_dias} días`} />
              <Fila etiqueta="N.º de guía" valor={orden.numero} mono />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cambiar estado</CardTitle>
              <CardDescription>
                Cada cambio queda escrito en la línea de tiempo, con tu nombre.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select
                value={nuevoEstado || undefined}
                onValueChange={(v) => setNuevoEstado(v as EstadoOrden)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Nuevo estado" />
                </SelectTrigger>
                <SelectContent>
                  {ESTADOS.filter((e) => e.valor !== orden.estado).map((e) => (
                    <SelectItem key={e.valor} value={e.valor}>
                      {e.etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {cerrando &&
                puedeVerPagos &&
                (revisandoPagos ? (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" /> Revisando los pagos de la guía…
                  </p>
                ) : hayPagos ? (
                  <div className="space-y-2">
                    <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <AlertCircle className="size-3.5 shrink-0" /> Devolución al cliente
                      </p>
                      <p className="mt-1 leading-snug">
                        Esta guía tiene pagos registrados. Devuélvelos con el mismo método con que
                        se recibieron:
                      </p>
                      <ul className="mt-2 space-y-1">
                        {pagosDevueltos.map((p) => (
                          <li key={p.id} className="flex justify-between gap-3">
                            <span className="min-w-0 font-medium">
                              {nombreMetodo(p.metodo)}
                              {p.referencia ? ` · ${p.referencia}` : ""}
                            </span>
                            <span className="shrink-0 tabular-nums">{soles(Number(p.monto))}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex justify-between gap-3 border-t border-amber-500/30 pt-1.5 font-semibold">
                        <span>Total a devolver</span>
                        <span className="tabular-nums">{soles(totalDevuelto)}</span>
                      </div>
                      {saldoPendiente > 0.009 && (
                        <p className="mt-1 leading-snug">
                          Queda un saldo pendiente de {soles(saldoPendiente)} que ya no se cobra.
                        </p>
                      )}
                    </div>
                    <label className="flex items-start gap-2 text-xs">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-teal-600"
                        checked={confirmoDevolucion}
                        onChange={(e) => setConfirmoDevolucion(e.target.checked)}
                      />
                      <span>Confirmo que devolví el pago al cliente por el mismo método.</span>
                    </label>
                  </div>
                ) : (
                  <p className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    Esta guía no tiene pagos registrados; no hay nada que devolver al cliente.
                  </p>
                ))}
              <Textarea
                rows={2}
                placeholder="Comentario opcional: qué se hizo o qué falta."
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
              />
              <Button
                className="w-full"
                onClick={moverEstado}
                disabled={
                  !nuevoEstado ||
                  ocupado === "estado" ||
                  (cerrando &&
                    puedeVerPagos &&
                    (revisandoPagos || (hayPagos && !confirmoDevolucion)))
                }
              >
                {ocupado === "estado" && <Loader2 className="size-4 animate-spin" />}
                Guardar cambio
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardList className="size-4 text-muted-foreground" /> Línea de tiempo
              </CardTitle>
              <CardDescription>Estado del equipo desde que ingresó.</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-5 border-l pl-5">
                {historial.map((paso, i) => {
                  const est = estadoInfo(paso.estado_nuevo);
                  const ultimo = i === historial.length - 1;
                  return (
                    <li key={paso.id} className="relative">
                      <span
                        className={cn(
                          "absolute -left-[26px] top-1 size-2.5 rounded-full ring-4 ring-background",
                          est.punto,
                          ultimo && "outline outline-2 outline-offset-2 outline-current",
                        )}
                      />
                      <p className="text-sm font-medium">{est.etiqueta}</p>
                      <p className="text-xs text-muted-foreground">
                        {verFechaHora(paso.creado_en)}
                        {paso.perfiles?.nombre_completo ? ` · ${paso.perfiles.nombre_completo}` : ""}
                      </p>
                      {paso.comentario && (
                        <p className="mt-1 rounded-md bg-muted px-2 py-1 text-xs leading-relaxed">
                          {paso.comentario}
                        </p>
                      )}
                    </li>
                  );
                })}
                {historial.length === 0 && (
                  <li className="text-sm text-muted-foreground">Todavía no hay movimientos.</li>
                )}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      {eq && hoja === "etiqueta" && (
        <EtiquetaImpresion
          codigo={eq.codigo}
          tipo={tipoEquipo[eq.tipo] ?? eq.tipo}
          cliente={cli?.nombre ?? "Sin cliente"}
          token={eq.qr_token}
        />
      )}
      {hoja === "diagnostico-ticket" && <HojaTicketDiagnostico datos={datosDiagnostico} />}
    </div>
  );
}

function Fila({
  etiqueta,
  valor,
  mono,
}: {
  etiqueta: string;
  valor: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{etiqueta}</span>
      <span className={cn("text-right font-medium", mono && "font-mono text-xs")}>{valor}</span>
    </div>
  );
}
