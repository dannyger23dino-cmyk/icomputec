import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronRight,
  Loader2,
  Package,
  Plus,
  Search,
  ShoppingCart,
  TrendingDown,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CATEGORIAS,
  diasDesde,
  diasSinRotacion,
  listarProductos,
  soles,
  type Producto,
} from "@/lib/db";
import { cn } from "@/lib/utils";
import { navegar, useRuta, volver } from "@/lib/ruta";
import DetalleProducto from "@/screens/DetalleProducto";
import ProductoForm from "@/screens/ProductoForm";
import CompraForm from "@/screens/CompraForm";

type Filtro = "todos" | "bajo" | "sin_rotacion" | "retirados";

export default function Inventario({ puedeEditar }: { puedeEditar: boolean }) {
  const ruta = useRuta();
  const sub = ruta[1] ?? null;
  const [productos, setProductos] = useState<Producto[]>([]);
  const [dias, setDias] = useState(90);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [lista, configurados] = await Promise.all([listarProductos(true), diasSinRotacion()]);
      setProductos(lista);
      setDias(configurados);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cargar el inventario.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (!sub) void cargar();
  }, [sub, cargar]);

  const activos = useMemo(() => productos.filter((p) => p.activo), [productos]);
  const retirados = useMemo(() => productos.filter((p) => !p.activo), [productos]);

  const bajoMinimo = useMemo(
    () => activos.filter((p) => p.stock_actual <= p.stock_minimo),
    [activos],
  );

  const sinRotacion = useMemo(
    () =>
      activos.filter((p) => {
        if (p.stock_actual <= 0) return false;
        const d = diasDesde(p.ultimo_movimiento_en ?? p.creado_en);
        return d !== null && d >= dias;
      }),
    [activos, dias],
  );

  const valor = useMemo(
    () => productos.reduce((suma, p) => suma + p.stock_actual * p.costo_ultimo, 0),
    [productos],
  );

  const visibles = useMemo(() => {
    const base =
      filtro === "retirados"
        ? retirados
        : filtro === "bajo"
          ? bajoMinimo
          : filtro === "sin_rotacion"
            ? sinRotacion
            : activos;
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return base;
    return base.filter((p) =>
      [p.nombre, p.sku, p.marca, p.modelo].filter(Boolean).some((v) =>
        String(v).toLowerCase().includes(texto),
      ),
    );
  }, [activos, retirados, bajoMinimo, sinRotacion, filtro, busqueda]);

  if (sub === "nuevo") {
    return (
      <ProductoForm
        onCancelar={() => volver("#/inventario")}
        onCreado={(id) => {
          void cargar();
          navegar(`#/inventario/${encodeURIComponent(id)}`, true);
        }}
      />
    );
  }

  if (sub === "compra") {
    return (
      <CompraForm
        onCancelar={() => volver("#/inventario")}
        onGuardada={() => {
          void cargar();
          volver("#/inventario");
        }}
      />
    );
  }

  if (sub) {
    return (
      <DetalleProducto
        productoId={sub}
        puedeEditar={puedeEditar}
        onVolver={() => volver("#/inventario")}
        onCambio={() => void cargar()}
      />
    );
  }

  const kpis = [
    { etiqueta: "Productos activos", valor: String(activos.length), detalle: "En el catálogo" },
    {
      etiqueta: "Bajo mínimo",
      valor: String(bajoMinimo.length),
      detalle: "Para reponer",
      alerta: bajoMinimo.length > 0,
    },
    { etiqueta: "Valor del inventario", valor: soles(valor), detalle: "Stock × último costo" },
    {
      etiqueta: "Sin rotación",
      valor: String(sinRotacion.length),
      detalle: `Sin movimiento en ${dias} días`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventario</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Repuestos, accesorios y equipos en venta. El stock baja solo cuando se usa un repuesto
            en una guía.
          </p>
        </div>
        {puedeEditar && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navegar("#/inventario/compra")}>
              <ShoppingCart className="size-4" /> Registrar compra
            </Button>
            <Button onClick={() => navegar("#/inventario/nuevo")}>
              <Plus className="size-4" /> Nuevo producto
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {cargando ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Leyendo el inventario…
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.map((k) => (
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

          <div className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Nombre, SKU o marca"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "todos" as Filtro, etiqueta: "Activos", cuenta: activos.length },
                { id: "bajo" as Filtro, etiqueta: "Bajo mínimo", cuenta: bajoMinimo.length },
                { id: "sin_rotacion" as Filtro, etiqueta: "Sin rotación", cuenta: sinRotacion.length },
                { id: "retirados" as Filtro, etiqueta: "Retirados", cuenta: retirados.length },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    filtro === f.id
                      ? "border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900"
                      : "border-border text-muted-foreground hover:bg-muted",
                  )}
                >
                  {f.etiqueta}
                  <span className="ml-1.5 tabular-nums opacity-60">{f.cuenta}</span>
                </button>
              ))}
            </div>
          </div>

          {visibles.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                  <Package className="size-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium">
                    {filtro === "retirados"
                      ? "No hay productos retirados"
                      : activos.length === 0
                        ? "El inventario está vacío"
                        : "Sin resultados"}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {filtro === "retirados"
                      ? "Los productos que retires del catálogo aparecerán aquí y podrás reactivarlos."
                      : activos.length === 0
                      ? "Registra tu primer producto o carga una compra a proveedor."
                      : "Cambia el filtro o borra la búsqueda."}
                  </p>
                </div>
                {activos.length === 0 && filtro !== "retirados" && puedeEditar && (
                  <Button onClick={() => navegar("#/inventario/nuevo")}>
                    <Plus className="size-4" /> Nuevo producto
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="hidden overflow-hidden py-0 lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead>Categoría</TableHead>
                      <TableHead className="text-right">Stock</TableHead>
                      <TableHead className="text-right">Mínimo</TableHead>
                      <TableHead className="text-right">Costo</TableHead>
                      <TableHead className="text-right">Venta</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibles.map((p) => {
                      const bajo = p.stock_actual <= p.stock_minimo;
                      return (
                        <TableRow
                          key={p.id}
                          className="cursor-pointer"
                          onClick={() => navegar(`#/inventario/${encodeURIComponent(p.id)}`)}
                        >
                          <TableCell>
                            <p className="font-medium">{p.nombre}</p>
                            <p className="text-xs text-muted-foreground">
                              <span className="font-mono">{p.sku}</span>
                              {p.marca ? ` · ${p.marca}` : ""}
                              {p.control_stock === "serie" ? " · por serie" : ""}
                            </p>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {CATEGORIAS.find((c) => c.valor === p.categoria)?.etiqueta ?? p.categoria}
                          </TableCell>
                          <TableCell className="text-right">
                            <span
                              className={cn(
                                "font-medium tabular-nums",
                                bajo && "text-destructive",
                              )}
                            >
                              {p.stock_actual}
                            </span>
                            <span className="text-xs text-muted-foreground"> {p.unidad}</span>
                          </TableCell>
                          <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                            {p.stock_minimo}
                          </TableCell>
                          <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                            {soles(p.costo_ultimo)}
                          </TableCell>
                          <TableCell className="text-right text-sm tabular-nums">
                            {soles(p.precio_venta)}
                          </TableCell>
                          <TableCell>
                            <ChevronRight className="size-4 text-muted-foreground" />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>

              <div className="space-y-2 lg:hidden">
                {visibles.map((p) => {
                  const bajo = p.stock_actual <= p.stock_minimo;
                  return (
                    <button
                      key={p.id}
                      onClick={() => navegar(`#/inventario/${encodeURIComponent(p.id)}`)}
                      className="w-full rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{p.nombre}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            <span className="font-mono">{p.sku}</span>
                            {p.marca ? ` · ${p.marca}` : ""}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "shrink-0 font-medium tabular-nums",
                            bajo
                              ? "border-destructive/30 bg-destructive/10 text-destructive"
                              : "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
                          )}
                        >
                          {bajo && <TrendingDown className="mr-1 size-3" />}
                          {p.stock_actual} {p.unidad}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        Mínimo {p.stock_minimo} · Venta {soles(p.precio_venta)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
