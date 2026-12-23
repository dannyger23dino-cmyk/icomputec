import { useState } from "react";
import { AlertCircle, Loader2, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { buscarCliente, crearCliente, documento, type ClienteEncontrado } from "@/lib/db";

export default function BuscadorCliente({
  valor,
  onCambio,
}: {
  valor: ClienteEncontrado | null;
  onCambio: (cliente: ClienteEncontrado | null) => void;
}) {
  const [numero, setNumero] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noEncontrado, setNoEncontrado] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState({ nombre: "", telefono: "", tipo: "DNI" });
  const [creando, setCreando] = useState(false);

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    if (!numero.trim()) {
      setError("Escribe el DNI o RUC del cliente.");
      return;
    }
    setBuscando(true);
    setError(null);
    setNoEncontrado(null);
    try {
      const encontrado = await buscarCliente(numero);
      if (encontrado) {
        onCambio(encontrado);
      } else {
        setNoEncontrado(numero.trim());
        setNuevo({ ...nuevo, nombre: "" });
      }
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo buscar al cliente.");
    } finally {
      setBuscando(false);
    }
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevo.nombre.trim()) {
      setError("Escribe el nombre del cliente.");
      return;
    }
    setCreando(true);
    setError(null);
    try {
      const creado = await crearCliente({
        tipo_documento: nuevo.tipo,
        numero_documento: noEncontrado ?? "",
        nombre: nuevo.nombre,
        telefono: nuevo.telefono,
      });
      onCambio(creado);
      setNoEncontrado(null);
      setNumero("");
      setNuevo({ nombre: "", telefono: "", tipo: "DNI" });
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo crear el cliente.");
    } finally {
      setCreando(false);
    }
  }

  if (valor) {
    return (
      <div className="flex items-start justify-between gap-3 rounded-lg border bg-muted/30 p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{valor.nombre}</p>
          <p className="text-xs text-muted-foreground">
            {documento[valor.tipo_documento] ?? valor.tipo_documento} {valor.numero_documento}
            {valor.telefono ? ` · ${valor.telefono}` : " · sin teléfono"}
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onCambio(null)}>
          <X className="size-3.5" /> Cambiar
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <form onSubmit={buscar} className="flex gap-2">
        <div className="flex-1">
          <Label htmlFor="buscar-doc" className="sr-only">
            Documento del cliente
          </Label>
          <Input
            id="buscar-doc"
            inputMode="numeric"
            placeholder="DNI o RUC del cliente"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" disabled={buscando}>
          {buscando ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
          Buscar
        </Button>
      </form>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {noEncontrado && (
        <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <UserPlus className="size-4" /> No existe un cliente con ese documento. Créalo:
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Tipo</Label>
              <Select value={nuevo.tipo} onValueChange={(v) => setNuevo({ ...nuevo, tipo: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(documento).map(([valor, etiqueta]) => (
                    <SelectItem key={valor} value={valor}>
                      {etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Documento</Label>
              <Input value={noEncontrado} readOnly className="bg-muted" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nuevo-nombre">Nombre completo</Label>
              <Input
                id="nuevo-nombre"
                placeholder="María Quispe Rojas"
                value={nuevo.nombre}
                onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nuevo-tel">Teléfono</Label>
              <Input
                id="nuevo-tel"
                placeholder="987 654 321"
                value={nuevo.telefono}
                onChange={(e) => setNuevo({ ...nuevo, telefono: e.target.value })}
              />
            </div>
          </div>
          <Button type="button" size="sm" onClick={crear} disabled={creando}>
            {creando && <Loader2 className="size-4 animate-spin" />}
            Crear cliente y usarlo
          </Button>
        </div>
      )}
    </div>
  );
}
