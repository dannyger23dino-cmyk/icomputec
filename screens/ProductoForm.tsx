import { useState } from "react";
import { AlertCircle, ArrowLeft, Loader2, PackagePlus } from "lucide-react";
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
import { CATEGORIAS, crearProducto, type Producto } from "@/lib/db";

type Form = {
  sku: string;
  nombre: string;
  categoria: Producto["categoria"];
  marca: string;
  modelo: string;
  unidad: string;
  precio_venta: string;
  stock_minimo: string;
  control_stock: Producto["control_stock"];
};

const INICIAL: Form = {
  sku: "",
  nombre: "",
  categoria: "repuesto",
  marca: "",
  modelo: "",
  unidad: "unidad",
  precio_venta: "0",
  stock_minimo: "0",
  control_stock: "cantidad",
};

export default function ProductoForm({
  onCancelar,
  onCreado,
}: {
  onCancelar: () => void;
  onCreado: (id: string) => void;
}) {
  const [form, setForm] = useState<Form>(INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (campo: keyof Form, valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.sku.trim()) {
      setError("Escribe el SKU o código interno del producto.");
      return;
    }
    if (!form.nombre.trim()) {
      setError("Falta el nombre del producto.");
      return;
    }

    setGuardando(true);
    try {
      const producto = await crearProducto({
        sku: form.sku,
        nombre: form.nombre,
        categoria: form.categoria,
        marca: form.marca,
        modelo: form.modelo,
        unidad: form.unidad,
        precio_venta: Number(form.precio_venta) || 0,
        stock_minimo: Number(form.stock_minimo) || 0,
        control_stock: form.control_stock,
      });
      onCreado(producto.id);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo crear el producto.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-6">
      <Button type="button" variant="ghost" size="sm" onClick={onCancelar} className="-ml-2">
        <ArrowLeft className="size-4" /> Volver al inventario
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nuevo producto</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Primero queda en el catálogo con stock cero; el stock entra cuando registras una compra.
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
          <CardTitle className="text-base">Identificación</CardTitle>
          <CardDescription>
            El SKU es tu código corto para buscar el producto en el mostrador.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sku">SKU / código</Label>
            <Input
              id="sku"
              placeholder="RAM-DDR4-8GB"
              value={form.sku}
              onChange={(e) => set("sku", e.target.value)}
              className="font-mono"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre</Label>
            <Input
              id="nombre"
              placeholder="Memoria RAM DDR4 8 GB 2666 MHz"
              value={form.nombre}
              onChange={(e) => set("nombre", e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Categoría</Label>
            <Select value={form.categoria} onValueChange={(v) => set("categoria", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIAS.map((c) => (
                  <SelectItem key={c.valor} value={c.valor}>
                    {c.etiqueta}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="unidad">Unidad de medida</Label>
            <Input
              id="unidad"
              placeholder="unidad, metro, caja…"
              value={form.unidad}
              onChange={(e) => set("unidad", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="marca">Marca</Label>
            <Input
              id="marca"
              placeholder="Kingston"
              value={form.marca}
              onChange={(e) => set("marca", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="modelo">Modelo</Label>
            <Input
              id="modelo"
              placeholder="KVR26S19S8/8"
              value={form.modelo}
              onChange={(e) => set("modelo", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Precios y control</CardTitle>
          <CardDescription>
            “Por serie” se usa en laptops e impresoras, donde cada equipo tiene su propio número de
            serie.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="venta">Precio de venta (S/)</Label>
            <Input
              id="venta"
              type="number"
              min="0"
              step="0.01"
              value={form.precio_venta}
              onChange={(e) => set("precio_venta", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="minimo">Stock mínimo</Label>
            <Input
              id="minimo"
              type="number"
              min="0"
              value={form.stock_minimo}
              onChange={(e) => set("stock_minimo", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Control de stock</Label>
            <Select value={form.control_stock} onValueChange={(v) => set("control_stock", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cantidad">Por cantidad</SelectItem>
                <SelectItem value="serie">Por número de serie</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <Button type="submit" disabled={guardando}>
          {guardando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <PackagePlus className="size-4" />
          )}
          {guardando ? "Creando…" : "Crear producto"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
