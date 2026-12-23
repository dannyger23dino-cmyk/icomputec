import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardList,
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
import { EtiquetaImpresion } from "@/components/qr-equipo";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { puedeEditarDiagnostico, type Perfil } from "@/lib/auth";
import {
  agregarRepuesto,
  cambiarEstado,
  ESTADOS,
  estadoInfo,
  guardarDiagnostico,
  listarHistorial,
  listarProductos,
  obtenerOrden,
  quitarRepuesto,
  repuestosDeOrden,
  soles,
  tipoEquipo,
  verFecha,
  verFechaHora,
  type EstadoOrden,
  type OrdenDetalle,
  type PasoHistorial,
  type Producto,
  type RepuestoOrden,
} from "@/lib/db";
import { cn } from "@/lib/utils";

const CARACTERISTICAS: { campo: keyof OrdenDetalle; etiqueta: string }[] = [
  { campo: "procesador", etiqueta: "Procesador" },
  { campo: "memoria", etiqueta: "Memoria RAM" },
  { campo: "almacenamiento", etiqueta: "SSD / HDD" },
  { campo: "placa_madre", etiqueta: "Placa madre" },
  { campo: "pantalla", etiqueta: "Pantalla" },
  { campo: "lector_optico", etiqueta: "Lector óptico" },
  { campo: "bateria", etiqueta: "Batería" },
  { campo: "adaptador", etiqueta: "Adaptador" },
];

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

  const [diag, setDiag] = useState({ encontrados: "", solucion: "", precio: "0", garantia: "30" });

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
    if (!cantidad || cantidad <= 0) {
      setError("La cantidad del repuesto debe ser mayor a cero.");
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
  const totalRepuestos = repuestos.reduce((s, r) => s + r.cantidad * r.precio_unitario, 0);
  const totalCobrar = Number(orden.precio_servicio) + totalRepuestos;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Guías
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
                    <Button type="button" variant="ghost" size="sm" onClick={() => window.print()}>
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Wrench className="size-4 text-muted-foreground" /> Repuestos usados
              </CardTitle>
              <CardDescription>
                Al agregar un repuesto, el stock baja solo y queda registrado en el kardex.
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
                    <li key={r.id} className="flex items-center gap-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {r.cantidad} × {r.productos?.nombre ?? "Repuesto"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          <span className="font-mono">{r.productos?.sku ?? "—"}</span> ·{" "}
                          {soles(r.precio_unitario)} c/u
                        </p>
                      </div>
                      <span className="tabular-nums font-medium">
                        {soles(r.cantidad * r.precio_unitario)}
                      </span>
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
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={sumarRepuesto} className="flex flex-wrap items-end gap-2">
                <div className="min-w-48 flex-1 space-y-1.5">
                  <Label>Repuesto</Label>
                  <Select
                    value={nuevoRep.productoId || undefined}
                    onValueChange={(v) => setNuevoRep({ ...nuevoRep, productoId: v })}
                  >
                    <SelectTrigger>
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
                  Agregar
                </Button>
              </form>
              {productos.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No hay productos en inventario. Créalos en el módulo Inventario.
                </p>
              )}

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
                <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold">
                  <span>Total a cobrar</span>
                  <span className="tabular-nums">{soles(totalCobrar)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Columna derecha */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Datos de la guía</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Fila etiqueta="Técnico" valor={orden.perfiles?.nombre_completo ?? "Sin asignar"} />
              <Fila etiqueta="Compromiso" valor={verFecha(orden.fecha_compromiso)} />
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
              <Textarea
                rows={2}
                placeholder="Comentario opcional: qué se hizo o qué falta."
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
              />
              <Button
                className="w-full"
                onClick={moverEstado}
                disabled={!nuevoEstado || ocupado === "estado"}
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

      {eq && (
        <EtiquetaImpresion
          codigo={eq.codigo}
          tipo={tipoEquipo[eq.tipo] ?? eq.tipo}
          cliente={cli?.nombre ?? "Sin cliente"}
          token={eq.qr_token}
        />
      )}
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
