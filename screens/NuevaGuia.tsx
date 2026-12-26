import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, BadgeCheck, Loader2, Search, UserRoundPlus } from "lucide-react";
import SelectorMetodo from "@/components/metodo-pago";
import { puedeVerCaja, type Perfil } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buscarCliente,
  crearGuia,
  garantiasDelEquipo,
  equiposDelCliente,
  guiasDelEquipo,
  hoyISO,
  listarServicios,
  listarTecnicos,
  nombreMetodo,
  registrarVenta,
  soles,
  tipoEquipo,
  verFecha,
  type ClienteEncontrado,
  type EquipoCliente,
  type GuiaEquipo,
  type MetodoPago,
  type Servicio,
  type Tecnico,
} from "@/lib/db";
import { cn } from "@/lib/utils";

type Form = {
  tipo_documento: string;
  numero_documento: string;
  nombre: string;
  telefono: string;
  equipoId: string;
  motivo_reingreso: "nuevo" | "mismo_problema" | "garantia";
  orden_origen_id: string;
  tipo: string;
  marca: string;
  modelo: string;
  numero_serie: string;
  servicio_id: string;
  tecnico_id: string;
  fecha_compromiso: string;
  procesador: string;
  memoria: string;
  almacenamiento: string;
  placa_madre: string;
  pantalla: string;
  lector_optico: string;
  bateria: string;
  adaptador: string;
  defectos_reportados: string;
  observaciones: string;
  precio_servicio: string;
  garantia_dias: string;
};

const INICIAL: Form = {
  tipo_documento: "DNI",
  numero_documento: "",
  nombre: "",
  telefono: "",
  equipoId: "nuevo",
  motivo_reingreso: "nuevo",
  orden_origen_id: "",
  tipo: "laptop",
  marca: "",
  modelo: "",
  numero_serie: "",
  servicio_id: "",
  tecnico_id: "",
  fecha_compromiso: "",
  procesador: "",
  memoria: "",
  almacenamiento: "",
  placa_madre: "",
  pantalla: "",
  lector_optico: "",
  bateria: "",
  adaptador: "",
  defectos_reportados: "",
  observaciones: "",
  precio_servicio: "0",
  garantia_dias: "30",
};

const CARACTERISTICAS: { campo: keyof Form; etiqueta: string; ejemplo: string }[] = [
  { campo: "procesador", etiqueta: "Procesador", ejemplo: "Core i5-1135G7" },
  { campo: "memoria", etiqueta: "Memoria RAM", ejemplo: "8 GB DDR4" },
  { campo: "almacenamiento", etiqueta: "SSD / HDD", ejemplo: "SSD 480 GB" },
  { campo: "placa_madre", etiqueta: "Placa madre", ejemplo: "HP DA0P5JMB6E0" },
  { campo: "pantalla", etiqueta: "Pantalla", ejemplo: '14" LED' },
  { campo: "lector_optico", etiqueta: "Lector óptico", ejemplo: "No tiene" },
  { campo: "bateria", etiqueta: "Batería", ejemplo: "Original, 3 celdas" },
  { campo: "adaptador", etiqueta: "Adaptador", ejemplo: "19V 3.42A" },
];

export default function NuevaGuia({
  perfil,
  onCancelar,
  onCreada,
}: {
  perfil: Perfil | null;
  onCancelar: () => void;
  onCreada: (ordenId: string, numero: string) => void;
}) {
  const [form, setForm] = useState<Form>(INICIAL);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [tecnicos, setTecnicos] = useState<Tecnico[]>([]);
  const [clienteEncontrado, setClienteEncontrado] = useState<ClienteEncontrado | null>(null);
  const [equipos, setEquipos] = useState<EquipoCliente[]>([]);
  const [guiasEquipo, setGuiasEquipo] = useState<GuiaEquipo[]>([]);
  const [garantiasActivas, setGarantiasActivas] = useState<Set<string>>(new Set());
  const [buscando, setBuscando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagoInicial, setPagoInicial] = useState<{
    monto: string;
    metodo: MetodoPago;
    referencia: string;
  }>({ monto: "", metodo: "efectivo", referencia: "" });
  const [fechaSaldo, setFechaSaldo] = useState("");
  const [guiaCreada, setGuiaCreada] = useState<{ id: string; numero: string } | null>(null);

  const puedeAnotarPago = puedeVerCaja(perfil?.rol);
  const precio = Number(form.precio_servicio) || 0;
  const montoInicial = puedeAnotarPago ? Number(pagoInicial.monto) || 0 : 0;
  const saldoInicial = Math.max(0, precio - montoInicial);
  const conPagoInicial = montoInicial > 0;

  const set = (campo: keyof Form, valor: string) =>
    setForm((f) => ({ ...f, [campo]: valor }));

  useEffect(() => {
    Promise.all([listarServicios(), listarTecnicos()])
      .then(([s, t]) => {
        setServicios(s);
        setTecnicos(t);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!form.equipoId || form.equipoId === "nuevo") {
      setGuiasEquipo([]);
      setGarantiasActivas(new Set());
      return;
    }

    let vigente = true;
    Promise.all([guiasDelEquipo(form.equipoId), garantiasDelEquipo(form.equipoId)])
      .then(([guias, garantias]) => {
        if (!vigente) return;
        setGuiasEquipo(guias);
        setGarantiasActivas(
          new Set(
            garantias
              .filter((g) => g.estado_calculado === "vigente" && g.orden_id)
              .map((g) => g.orden_id as string),
          ),
        );
      })
      .catch((e: Error) => {
        if (vigente) setError(e.message);
      });

    return () => {
      vigente = false;
    };
  }, [form.equipoId]);

  async function buscar() {
    if (!form.numero_documento.trim()) return;
    setBuscando(true);
    setError(null);
    try {
      const encontrado = await buscarCliente(form.numero_documento);
      setClienteEncontrado(encontrado);
      if (encontrado) {
        setForm((f) => ({
          ...f,
          nombre: encontrado.nombre,
          telefono: encontrado.telefono ?? "",
          tipo_documento: encontrado.tipo_documento,
        }));
        setEquipos(await equiposDelCliente(encontrado.id));
      } else {
        setEquipos([]);
        setForm((f) => ({ ...f, equipoId: "nuevo" }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo buscar el cliente.");
    } finally {
      setBuscando(false);
    }
  }

  async function registrar(e: React.FormEvent) {
    e.preventDefault();
    if (guiaCreada) {
      onCreada(guiaCreada.id, guiaCreada.numero);
      return;
    }
    setError(null);

    if (!form.nombre.trim() || !form.numero_documento.trim()) {
      setError("Faltan los datos del cliente: documento y nombre.");
      return;
    }
    if (!form.servicio_id) {
      setError("Elige el servicio que se va a realizar.");
      return;
    }
    if (!form.tecnico_id) {
      setError("Asigna el técnico encargado.");
      return;
    }
    if (!form.fecha_compromiso) {
      setError("Indica la fecha prevista de regreso del equipo.");
      return;
    }
    if (form.motivo_reingreso !== "nuevo") {
      if (!form.orden_origen_id) {
        setError("Selecciona la guía anterior relacionada con este reingreso.");
        return;
      }
      if (
        form.motivo_reingreso === "garantia" &&
        !garantiasActivas.has(form.orden_origen_id)
      ) {
        setError("La guía seleccionada no tiene una garantía vigente para este equipo.");
        return;
      }
    }
    if (puedeAnotarPago && pagoInicial.monto.trim() && !(Number(pagoInicial.monto) >= 0)) {
      setError("El pago inicial no puede ser negativo.");
      return;
    }
    if (conPagoInicial) {
      if (precio <= 0) {
        setError("Para anotar un pago inicial, escribe primero el precio del servicio.");
        return;
      }
      if (montoInicial > precio + 0.01) {
        setError(`El pago inicial no puede superar el precio del servicio (${soles(precio)}).`);
        return;
      }
      if (saldoInicial > 0.009 && !fechaSaldo) {
        setError("Si queda saldo del servicio, indica la fecha en que el cliente pagará el resto.");
        return;
      }
    }

    setGuardando(true);
    try {
      const resultado = await crearGuia({
        clienteId: clienteEncontrado?.id ?? null,
        cliente: {
          tipo_documento: form.tipo_documento,
          numero_documento: form.numero_documento,
          nombre: form.nombre,
          telefono: form.telefono,
        },
        equipoId: form.equipoId === "nuevo" ? null : form.equipoId,
        equipo: {
          tipo: form.tipo,
          marca: form.marca,
          modelo: form.modelo,
          numero_serie: form.numero_serie,
        },
        orden: {
          servicio_id: form.servicio_id,
          tecnico_id: form.tecnico_id,
          fecha_compromiso: form.fecha_compromiso
            ? new Date(`${form.fecha_compromiso}T18:00:00`).toISOString()
            : "",
          procesador: form.procesador,
          memoria: form.memoria,
          almacenamiento: form.almacenamiento,
          placa_madre: form.placa_madre,
          pantalla: form.pantalla,
          lector_optico: form.lector_optico,
          bateria: form.bateria,
          adaptador: form.adaptador,
          defectos_reportados: form.defectos_reportados,
          observaciones: form.observaciones,
          precio_servicio: precio,
          garantia_dias: Number(form.garantia_dias) || 0,
          motivo_reingreso: form.motivo_reingreso,
          orden_origen_id: form.orden_origen_id || null,
        },
      });
      setGuiaCreada({ id: resultado.orden_id, numero: resultado.numero });

      if (conPagoInicial) {
        const servicio = servicios.find((s) => s.id === form.servicio_id);
        let clienteId = clienteEncontrado?.id ?? null;
        if (!clienteId) {
          try {
            clienteId = (await buscarCliente(form.numero_documento))?.id ?? null;
          } catch {
            clienteId = null;
          }
        }
        try {
          await registrarVenta({
            clienteId,
            ordenId: resultado.orden_id,
            items: [
              {
                descripcion: servicio
                  ? `${servicio.nombre} · Mano de obra`
                  : "Mano de obra",
                cantidad: 1,
                precio_unitario: precio,
              },
            ],
            pagos: [
              {
                monto: montoInicial,
                metodo: pagoInicial.metodo,
                referencia: pagoInicial.referencia.trim() || undefined,
              },
            ],
            fechaVencimiento: saldoInicial > 0.009 ? fechaSaldo : null,
          });
        } catch (falla) {
          setError(
            `La guía ${resultado.numero} quedó registrada, pero no se pudo anotar el pago inicial: ${
              falla instanceof Error ? falla.message : "error desconocido"
            }. Puedes registrar el cobro desde el detalle de la guía cuando esté lista.`,
          );
          return;
        }
      }

      onCreada(resultado.orden_id, resultado.numero);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo registrar la guía.");
    } finally {
      setGuardando(false);
    }
  }

  const equipoElegido = equipos.find((e) => e.id === form.equipoId);
  const guiasOrigen = guiasEquipo.filter(
    (guia) => form.motivo_reingreso !== "garantia" || garantiasActivas.has(guia.id),
  );

  return (
    <form onSubmit={registrar} className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={onCancelar} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver a la lista
        </Button>
        <span className="text-xs text-muted-foreground">
          El número de guía se genera solo al guardar (OS-año-correlativo).
        </span>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nueva guía de servicio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Registra el equipo que entra al taller. Todo queda en una sola guía.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="leading-snug">{error}</span>
        </div>
      )}

      {/* 1. Cliente */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Datos del cliente</CardTitle>
          <CardDescription>
            Escribe el documento y toca Buscar: si ya vino antes, se reutiliza su ficha.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Tipo de documento</Label>
            <Select
              value={form.tipo_documento}
              onValueChange={(v) => set("tipo_documento", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DNI">DNI</SelectItem>
                <SelectItem value="RUC">RUC</SelectItem>
                <SelectItem value="CE">Carné de extranjería</SelectItem>
                <SelectItem value="PASAPORTE">Pasaporte</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="doc">Número de documento</Label>
            <div className="flex gap-2">
              <Input
                id="doc"
                inputMode="numeric"
                placeholder="70451236"
                value={form.numero_documento}
                onChange={(e) => {
                  set("numero_documento", e.target.value);
                  setClienteEncontrado(null);
                }}
                required
              />
              <Button
                type="button"
                variant="secondary"
                onClick={buscar}
                disabled={buscando || !form.numero_documento.trim()}
              >
                {buscando ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                Buscar
              </Button>
            </div>
          </div>

          {clienteEncontrado && (
            <div className="sm:col-span-2 flex items-center gap-2 rounded-md border border-teal-600/30 bg-teal-600/5 px-3 py-2 text-sm">
              <BadgeCheck className="size-4 text-teal-600" />
              <span className="text-teal-800 dark:text-teal-300">
                Cliente ya registrado: <strong>{clienteEncontrado.nombre}</strong>
                {equipos.length > 0 && ` · ${equipos.length} equipo(s) en su historial`}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre completo</Label>
            <Input
              id="nombre"
              placeholder="María Quispe Huamán"
              value={form.nombre}
              onChange={(e) => set("nombre", e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="telefono">Teléfono</Label>
            <Input
              id="telefono"
              inputMode="tel"
              placeholder="987 654 321"
              value={form.telefono}
              onChange={(e) => set("telefono", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* 2. Equipo */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Equipo que ingresa</CardTitle>
          <CardDescription>
            Cada equipo recibe un código interno (EQ-0001) que sirve para su historial.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {equipos.length > 0 && (
            <div className="space-y-1.5">
              <Label>¿Es un equipo que ya atendimos?</Label>
              <Select
                value={form.equipoId}
                onValueChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    equipoId: v,
                    motivo_reingreso: "nuevo",
                    orden_origen_id: "",
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nuevo">Equipo nuevo</SelectItem>
                  {equipos.map((eq) => (
                    <SelectItem key={eq.id} value={eq.id}>
                      {eq.codigo} · {tipoEquipo[eq.tipo] ?? eq.tipo}
                      {eq.marca ? ` ${eq.marca}` : ""}
                      {eq.modelo ? ` ${eq.modelo}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {equipoElegido ? (
            <div className="rounded-md border bg-muted/40 px-3 py-2.5 text-sm">
              <p className="font-medium">
                {equipoElegido.codigo} · {tipoEquipo[equipoElegido.tipo] ?? equipoElegido.tipo}
              </p>
              <p className="text-muted-foreground">
                {[equipoElegido.marca, equipoElegido.modelo].filter(Boolean).join(" ") || "Sin marca"}
                {equipoElegido.numero_serie ? ` · Serie ${equipoElegido.numero_serie}` : ""}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tipo de equipo</Label>
                <Select value={form.tipo} onValueChange={(v) => set("tipo", v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="laptop">Laptop</SelectItem>
                    <SelectItem value="pc">PC de escritorio</SelectItem>
                    <SelectItem value="impresora">Impresora</SelectItem>
                    <SelectItem value="otro">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="serie">Número de serie</Label>
                <Input
                  id="serie"
                  placeholder="5CD1234ABC"
                  value={form.numero_serie}
                  onChange={(e) => set("numero_serie", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="marca">Marca</Label>
                <Input
                  id="marca"
                  placeholder="HP"
                  value={form.marca}
                  onChange={(e) => set("marca", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="modelo">Modelo</Label>
                <Input
                  id="modelo"
                  placeholder="Pavilion 14-dv0"
                  value={form.modelo}
                  onChange={(e) => set("modelo", e.target.value)}
                />
              </div>
            </div>
          )}

          {equipoElegido && (
            <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>¿Cómo regresa el equipo?</Label>
                <Select
                  value={form.motivo_reingreso}
                  onValueChange={(v) =>
                    setForm((f) => ({
                      ...f,
                      motivo_reingreso: v as Form["motivo_reingreso"],
                      orden_origen_id: "",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nuevo">Nueva atención</SelectItem>
                    <SelectItem value="mismo_problema">Vuelve por el mismo problema</SelectItem>
                    <SelectItem value="garantia">Vuelve por garantía</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.motivo_reingreso !== "nuevo" && (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>Guía anterior</Label>
                  <Select
                    value={form.orden_origen_id || undefined}
                    onValueChange={(v) => set("orden_origen_id", v)}
                    disabled={guiasOrigen.length === 0}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Elige la guía relacionada" />
                    </SelectTrigger>
                    <SelectContent>
                      {guiasOrigen.map((guia) => (
                        <SelectItem key={guia.id} value={guia.id}>
                          {guia.numero} · {guia.servicios?.nombre ?? "Servicio"} ·{" "}
                          {verFecha(guia.fecha_ingreso)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {guiasOrigen.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {form.motivo_reingreso === "garantia"
                        ? "No hay una garantía vigente para este equipo."
                        : "Este equipo aún no tiene una guía anterior."}
                    </p>
                  )}
                  {form.motivo_reingreso === "garantia" && guiasOrigen.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Solo aparecen guías con garantía vigente.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. Servicio */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">3. Servicio y responsable</CardTitle>
          <CardDescription>
            El técnico verá esta guía en su lista. Registra cuándo esperas que el equipo regrese al
            cliente.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Servicio solicitado</Label>
            <Select value={form.servicio_id} onValueChange={(v) => set("servicio_id", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Elige el servicio" />
              </SelectTrigger>
              <SelectContent>
                {servicios.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.codigo} · {s.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Técnico encargado</Label>
            <Select value={form.tecnico_id} onValueChange={(v) => set("tecnico_id", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Elige al técnico" />
              </SelectTrigger>
              <SelectContent>
                {tecnicos.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.nombre_completo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="compromiso">Fecha prevista de regreso/entrega</Label>
            <Input
              id="compromiso"
              type="date"
              min={hoyISO()}
              value={form.fecha_compromiso}
              onChange={(e) => set("fecha_compromiso", e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="precio">Precio del servicio (S/)</Label>
            <Input
              id="precio"
              type="number"
              min="0"
              step="0.01"
              value={form.precio_servicio}
              onChange={(e) => set("precio_servicio", e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="garantia">Garantía (días)</Label>
            <Input
              id="garantia"
              type="number"
              min="0"
              value={form.garantia_dias}
              onChange={(e) => set("garantia_dias", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* 4. Pago inicial */}
      {puedeAnotarPago && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">4. Pago inicial (opcional)</CardTitle>
            <CardDescription>
              Si el cliente deja un adelanto al entregar su equipo, anótalo con su método de pago.
              Se registra la venta de la mano de obra por el precio del servicio y el saldo queda
              por cobrar.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pago-inicial">Monto inicial (S/)</Label>
              <Input
                id="pago-inicial"
                type="number"
                min="0"
                step="0.01"
                placeholder="0"
                value={pagoInicial.monto}
                onChange={(e) => setPagoInicial((p) => ({ ...p, monto: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Déjalo vacío o en 0 si no deja adelanto: la guía se registra igual y se cobra al
                entregar.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pago-inicial-ref">Referencia (opcional)</Label>
              <Input
                id="pago-inicial-ref"
                placeholder="Nro. de operación Yape, voucher…"
                value={pagoInicial.referencia}
                onChange={(e) => setPagoInicial((p) => ({ ...p, referencia: e.target.value }))}
                disabled={!conPagoInicial}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Método de pago</Label>
              <SelectorMetodo
                valor={pagoInicial.metodo}
                onChange={(metodo) => setPagoInicial((p) => ({ ...p, metodo }))}
                prefijoId="inicial-metodo"
              />
            </div>

            {conPagoInicial && precio <= 0 && (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                Escribe primero el precio del servicio para poder anotar un pago inicial.
              </p>
            )}

            {conPagoInicial && precio > 0 && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4 text-sm sm:col-span-2">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Precio del servicio</span>
                  <span className="tabular-nums">{soles(precio)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">
                    Pago inicial ({nombreMetodo(pagoInicial.metodo)})
                  </span>
                  <span className="tabular-nums">{soles(montoInicial)}</span>
                </div>
                <div className="flex justify-between gap-3 border-t pt-1.5 font-semibold">
                  <span>Saldo pendiente</span>
                  <span className="tabular-nums">{soles(saldoInicial)}</span>
                </div>
                {montoInicial > precio + 0.01 && (
                  <p className="text-xs text-destructive">
                    El pago inicial no puede superar el precio del servicio ({soles(precio)}).
                  </p>
                )}
                {saldoInicial > 0.009 && (
                  <div className="space-y-1.5 sm:max-w-xs">
                    <Label htmlFor="saldo-fecha">Fecha de pago del saldo</Label>
                    <Input
                      id="saldo-fecha"
                      type="date"
                      min={hoyISO()}
                      value={fechaSaldo}
                      onChange={(e) => setFechaSaldo(e.target.value)}
                    />
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 5. Caracteristicas */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">5. Características del equipo</CardTitle>
          <CardDescription>
            Es la foto del día de ingreso. Si el equipo vuelve meses después, se registra de nuevo
            en su propia guía.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CARACTERISTICAS.map((c) => (
            <div key={c.campo} className="space-y-1.5">
              <Label htmlFor={c.campo}>{c.etiqueta}</Label>
              <Input
                id={c.campo}
                placeholder={c.ejemplo}
                value={form[c.campo]}
                onChange={(e) => set(c.campo, e.target.value)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* 6. Detalle */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">6. Detalle del ingreso</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="defectos">Defectos reportados por el cliente</Label>
            <Textarea
              id="defectos"
              rows={3}
              placeholder="No enciende, la luz de carga parpadea…"
              value={form.defectos_reportados}
              onChange={(e) => set("defectos_reportados", e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs">Observaciones</Label>
            <Textarea
              id="obs"
              rows={2}
              placeholder="Trae cargador y funda. Pantalla con rayón en la esquina."
              value={form.observaciones}
              onChange={(e) => set("observaciones", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3 pb-4">
        <Button type="submit" disabled={guardando}>
          {guardando ? <Loader2 className="size-4 animate-spin" /> : <UserRoundPlus className="size-4" />}
          {guardando ? "Registrando…" : guiaCreada ? `Ir a la guía ${guiaCreada.numero}` : "Registrar guía"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
          Cancelar
        </Button>
        <span className={cn("text-xs text-muted-foreground", guardando && "opacity-60")}>
          El estado inicial queda como “Recibido” y aparece en la línea de tiempo.
        </span>
      </div>
    </form>
  );
}
