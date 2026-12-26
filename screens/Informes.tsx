import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Plus,
  Printer,
  Save,
  Search,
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
import { HojaTicketInforme } from "@/components/hojas-impresion";
import { useImpresion } from "@/lib/imprimir";
import { archivoInforme, pdfInforme } from "@/lib/documentos";
import { descargarPdf } from "@/lib/pdf";
import type { Perfil } from "@/lib/auth";
import { navegar, useRuta, volver } from "@/lib/ruta";
import {
  crearInforme,
  listarInformes,
  listarOrdenes,
  obtenerInforme,
  obtenerOrden,
  tipoEquipo,
  verFecha,
  verFechaHora,
  type InformeTecnico,
  type NuevoInforme,
  type OrdenLista,
} from "@/lib/db";

export default function Informes({
  perfil,
  onAbrirGuia,
}: {
  perfil: Perfil | null;
  onAbrirGuia?: (id: string) => void;
}) {
  const ruta = useRuta();
  const sub = ruta[1] ?? null;
  const [informes, setInformes] = useState<InformeTecnico[]>([]);
  const [ordenes, setOrdenes] = useState<OrdenLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [lista, os] = await Promise.all([listarInformes(), listarOrdenes()]);
      setInformes(lista);
      setOrdenes(os);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudieron cargar los informes.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return informes;
    return informes.filter((inf) =>
      [inf.numero, inf.cliente_nombre, inf.orden_numero ?? "", inf.equipo_codigo ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [informes, busqueda]);

  if (sub === "nuevo") {
    return (
      <FormularioInforme
        ordenes={ordenes}
        perfil={perfil}
        onCancelar={() => volver("#/informes")}
        onCreado={(inf) => {
          void cargar();
          navegar(`#/informes/${encodeURIComponent(inf.id)}`, true);
        }}
      />
    );
  }

  if (sub) {
    if (cargando) {
      return (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Cargando informe…
        </div>
      );
    }
    const informe = informes.find((i) => i.id === sub);
    if (!informe) {
      return (
        <div className="space-y-4">
          <Button variant="ghost" size="sm" onClick={() => volver("#/informes")} className="-ml-2">
            <ArrowLeft className="size-4" /> Volver
          </Button>
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            No se encontró el informe.
          </div>
        </div>
      );
    }
    return (
      <DetalleInforme
        informe={informe}
        onVolver={() => volver("#/informes")}
        onAbrirGuia={onAbrirGuia}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Informes técnicos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Se imprimen en ticketera (80 mm) con técnico encargado y firma, o se descargan en
            PDF, con datos del cliente, del equipo, defectos reportados y solución.
          </p>
        </div>
        <Button onClick={() => navegar("#/informes/nuevo")}>
          <Plus className="size-4" /> Nuevo informe
        </Button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      {cargando ? (
        <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Cargando informes…
        </div>
      ) : informes.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex size-11 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
              <FileText className="size-5" />
            </div>
            <div>
              <p className="font-medium">Todavía no hay informes técnicos</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Crea el primero eligiendo una guía de servicio: los datos se llenan solos.
              </p>
            </div>
            <Button onClick={() => navegar("#/informes/nuevo")}>
              <Plus className="size-4" /> Nuevo informe
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="relative sm:max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar por número, cliente, guía o equipo"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            {filtrados.map((inf) => (
              <button
                key={inf.id}
                onClick={() => navegar(`#/informes/${encodeURIComponent(inf.id)}`)}
                className="flex w-full items-center gap-3 rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/50"
              >
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-teal-600/10 text-teal-700">
                  <FileText className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold">{inf.numero}</span>
                    <span className="text-xs text-muted-foreground">{verFecha(inf.creado_en)}</span>
                    {inf.orden_numero && (
                      <span className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                        Guía {inf.orden_numero}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-medium">{inf.cliente_nombre}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {tipoEquipo[inf.equipo_tipo ?? "otro"] ?? inf.equipo_tipo ?? "Equipo"}
                    {[inf.equipo_marca, inf.equipo_modelo].filter(Boolean).length > 0
                      ? ` · ${[inf.equipo_marca, inf.equipo_modelo].filter(Boolean).join(" ")}`
                      : ""}
                    {inf.equipo_codigo ? ` · ${inf.equipo_codigo}` : ""}
                    {inf.tecnico ? ` · ${inf.tecnico}` : ""}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
            {filtrados.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Sin resultados con esa búsqueda.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const BORRADOR_VACIO = {
  ordenNumero: "",
  clienteNombre: "",
  clienteDocumento: "",
  clienteTelefono: "",
  equipoCodigo: "",
  equipoTipo: "otro",
  equipoMarca: "",
  equipoModelo: "",
  equipoSerie: "",
  defectosReportados: "",
  diagnostico: "",
  solucion: "",
  tecnico: "",
  garantiaDias: "",
};

function FormularioInforme({
  ordenes,
  perfil,
  onCancelar,
  onCreado,
}: {
  ordenes: OrdenLista[];
  perfil: Perfil | null;
  onCancelar: () => void;
  onCreado: (informe: InformeTecnico) => void;
}) {
  const [ordenId, setOrdenId] = useState("");
  const [cargandoGuia, setCargandoGuia] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [borrador, setBorrador] = useState({
    ...BORRADOR_VACIO,
    tecnico: perfil?.nombre_completo ?? "",
  });

  function campo(clave: keyof typeof BORRADOR_VACIO, valor: string) {
    setBorrador((b) => ({ ...b, [clave]: valor }));
  }

  async function elegirGuia(id: string) {
    setOrdenId(id);
    setError(null);
    setCargandoGuia(true);
    try {
      const o = await obtenerOrden(id);
      const cli = o.equipos?.clientes ?? null;
      setBorrador({
        ordenNumero: o.numero,
        clienteNombre: cli?.nombre ?? "",
        clienteDocumento: cli?.numero_documento ?? "",
        clienteTelefono: cli?.telefono ?? "",
        equipoCodigo: o.equipos?.codigo ?? "",
        equipoTipo: o.equipos?.tipo ?? "otro",
        equipoMarca: o.equipos?.marca ?? "",
        equipoModelo: o.equipos?.modelo ?? "",
        equipoSerie: o.equipos?.numero_serie ?? "",
        defectosReportados: o.defectos_reportados ?? "",
        diagnostico: o.defectos_encontrados ?? "",
        solucion: o.solucion ?? "",
        tecnico: o.perfiles?.nombre_completo ?? perfil?.nombre_completo ?? "",
        garantiaDias: String(o.garantia_dias ?? ""),
      });
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo leer la guía.");
    } finally {
      setCargandoGuia(false);
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!ordenId) {
      setError("Elige la guía de servicio para armar el informe.");
      return;
    }
    if (!borrador.clienteNombre.trim()) {
      setError("Escribe el nombre del cliente.");
      return;
    }
    if (!borrador.solucion.trim()) {
      setError("Escribe la solución aplicada.");
      return;
    }
    const datos: NuevoInforme = {
      ordenId,
      ordenNumero: borrador.ordenNumero,
      clienteNombre: borrador.clienteNombre,
      clienteDocumento: borrador.clienteDocumento,
      clienteTelefono: borrador.clienteTelefono,
      equipoCodigo: borrador.equipoCodigo,
      equipoTipo: borrador.equipoTipo,
      equipoMarca: borrador.equipoMarca,
      equipoModelo: borrador.equipoModelo,
      equipoSerie: borrador.equipoSerie,
      defectosReportados: borrador.defectosReportados,
      diagnostico: borrador.diagnostico,
      solucion: borrador.solucion,
      tecnico: borrador.tecnico,
      garantiaDias: borrador.garantiaDias.trim() ? Number(borrador.garantiaDias) : null,
    };
    setGuardando(true);
    try {
      const res = await crearInforme(datos);
      const creado = await obtenerInforme(res.informe_id);
      onCreado(creado);
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo guardar el informe.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onCancelar} className="-ml-2">
        <ArrowLeft className="size-4" /> Informes
      </Button>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nuevo informe técnico</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Elige la guía y el informe se llena con sus datos. Puedes corregir cualquier campo antes
          de guardarlo.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Guía de servicio</CardTitle>
          <CardDescription>
            Se usan el cliente, el equipo y lo registrado en el diagnóstico de esa guía.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Select value={ordenId || undefined} onValueChange={(v) => void elegirGuia(v)}>
            <SelectTrigger className="sm:max-w-xl">
              <SelectValue placeholder="Elige una guía" />
            </SelectTrigger>
            <SelectContent>
              {ordenes.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.numero} · {o.equipos?.clientes?.nombre ?? "Sin cliente"} ·{" "}
                  {o.equipos?.codigo ?? "—"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {cargandoGuia && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Leyendo la guía…
            </p>
          )}
        </CardContent>
      </Card>

      <form onSubmit={guardar} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos del cliente</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="inf-cliente">Nombre del cliente *</Label>
              <Input
                id="inf-cliente"
                value={borrador.clienteNombre}
                onChange={(e) => campo("clienteNombre", e.target.value)}
                placeholder="Nombre completo o razón social"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-documento">Documento</Label>
              <Input
                id="inf-documento"
                value={borrador.clienteDocumento}
                onChange={(e) => campo("clienteDocumento", e.target.value)}
                placeholder="DNI, RUC, CE o pasaporte"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-telefono">Teléfono</Label>
              <Input
                id="inf-telefono"
                value={borrador.clienteTelefono}
                onChange={(e) => campo("clienteTelefono", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos del equipo</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="inf-codigo">Código del equipo</Label>
              <Input
                id="inf-codigo"
                value={borrador.equipoCodigo}
                onChange={(e) => campo("equipoCodigo", e.target.value)}
                placeholder="EQ-0001"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-tipo">Tipo</Label>
              <Select value={borrador.equipoTipo} onValueChange={(v) => campo("equipoTipo", v)}>
                <SelectTrigger id="inf-tipo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(tipoEquipo).map(([valor, etiqueta]) => (
                    <SelectItem key={valor} value={valor}>
                      {etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-marca">Marca</Label>
              <Input
                id="inf-marca"
                value={borrador.equipoMarca}
                onChange={(e) => campo("equipoMarca", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-modelo">Modelo</Label>
              <Input
                id="inf-modelo"
                value={borrador.equipoModelo}
                onChange={(e) => campo("equipoModelo", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-serie">N.º de serie</Label>
              <Input
                id="inf-serie"
                value={borrador.equipoSerie}
                onChange={(e) => campo("equipoSerie", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Defectos reportados</CardTitle>
            <CardDescription>Lo que el cliente contó al dejar el equipo.</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              id="inf-defectos"
              aria-label="Defectos reportados"
              rows={3}
              value={borrador.defectosReportados}
              onChange={(e) => campo("defectosReportados", e.target.value)}
              placeholder="Qué falla presenta el equipo según el cliente…"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Solución</CardTitle>
            <CardDescription>Diagnóstico del técnico y solución aplicada.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="inf-diagnostico">Diagnóstico</Label>
              <Textarea
                id="inf-diagnostico"
                rows={3}
                value={borrador.diagnostico}
                onChange={(e) => campo("diagnostico", e.target.value)}
                placeholder="Qué se encontró al revisar el equipo…"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-solucion">Solución aplicada *</Label>
              <Textarea
                id="inf-solucion"
                rows={4}
                value={borrador.solucion}
                onChange={(e) => campo("solucion", e.target.value)}
                placeholder="Qué se hizo para dejarlo funcionando…"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Responsable</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="inf-tecnico">Técnico</Label>
              <Input
                id="inf-tecnico"
                value={borrador.tecnico}
                onChange={(e) => campo("tecnico", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inf-garantia">Garantía (días)</Label>
              <Input
                id="inf-garantia"
                type="number"
                min="0"
                value={borrador.garantiaDias}
                onChange={(e) => campo("garantiaDias", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={guardando}>
            {guardando ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            {guardando ? "Guardando…" : "Guardar informe"}
          </Button>
          <Button type="button" variant="outline" onClick={onCancelar} disabled={guardando}>
            Cancelar
          </Button>
        </div>
      </form>
    </div>
  );
}

function DetalleInforme({
  informe,
  onVolver,
  onAbrirGuia,
}: {
  informe: InformeTecnico;
  onVolver: () => void;
  onAbrirGuia?: (id: string) => void;
}) {
  const { hoja, imprimir } = useImpresion();
  const [error, setError] = useState<string | null>(null);

  function bajarPdf() {
    setError(null);
    try {
      descargarPdf(pdfInforme(informe), archivoInforme(informe));
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo generar el PDF.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Informes
        </Button>
        <div className="flex flex-wrap gap-2">
          {informe.orden_id && onAbrirGuia && (
            <Button variant="outline" size="sm" onClick={() => onAbrirGuia(informe.orden_id as string)}>
              Ver guía
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => imprimir("informe-ticket")}>
            <Printer className="size-4" /> Imprimir ticketera
          </Button>
          <Button size="sm" onClick={bajarPdf}>
            <Download className="size-4" /> Descargar PDF
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error}
        </div>
      )}

      <Card className="mx-auto max-w-3xl">
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-teal-700">
                ICOMPUTEC · Servicio técnico
              </p>
              <CardTitle className="mt-1 text-2xl">Informe técnico</CardTitle>
              <CardDescription className="mt-1 font-mono text-xs">
                {informe.numero} · {verFechaHora(informe.creado_en)}
                {informe.orden_numero ? ` · Guía ${informe.orden_numero}` : ""}
              </CardDescription>
            </div>
            <span className="text-xs text-muted-foreground">
              Responsable: {informe.tecnico || "—"}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 pt-6 text-sm">
          <div className="grid gap-6 sm:grid-cols-2">
            <BloqueVista titulo="Datos del cliente">
              <DatoVista etiqueta="Nombre" valor={informe.cliente_nombre} />
              <DatoVista etiqueta="Documento" valor={informe.cliente_documento ?? ""} />
              <DatoVista etiqueta="Teléfono" valor={informe.cliente_telefono ?? ""} />
            </BloqueVista>
            <BloqueVista titulo="Datos del equipo">
              <DatoVista etiqueta="Código" valor={informe.equipo_codigo ?? ""} />
              <DatoVista
                etiqueta="Tipo"
                valor={
                  informe.equipo_tipo
                    ? (tipoEquipo[informe.equipo_tipo] ?? informe.equipo_tipo)
                    : ""
                }
              />
              <DatoVista etiqueta="Marca" valor={informe.equipo_marca ?? ""} />
              <DatoVista etiqueta="Modelo" valor={informe.equipo_modelo ?? ""} />
              <DatoVista etiqueta="N.º de serie" valor={informe.equipo_serie ?? ""} />
            </BloqueVista>
          </div>

          <BloqueVista titulo="Defectos reportados">
            <p className="whitespace-pre-line leading-relaxed">
              {informe.defectos_reportados?.trim() || "Sin registrar."}
            </p>
          </BloqueVista>

          <BloqueVista titulo="Solución">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Diagnóstico
            </p>
            <p className="whitespace-pre-line leading-relaxed">
              {informe.diagnostico?.trim() || "Sin registrar."}
            </p>
            <p className="mb-1 mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Solución aplicada
            </p>
            <p className="whitespace-pre-line leading-relaxed">{informe.solucion}</p>
          </BloqueVista>

          {informe.garantia_dias ? (
            <p className="text-xs text-muted-foreground">Garantía: {informe.garantia_dias} días</p>
          ) : null}
        </CardContent>
      </Card>

      {hoja === "informe-ticket" && <HojaTicketInforme informe={informe} />}
    </div>
  );
}

function BloqueVista({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="border-b pb-1 text-xs font-semibold uppercase tracking-wide text-teal-700">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function DatoVista({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex gap-2 text-sm">
      <span className="w-28 shrink-0 text-muted-foreground">{etiqueta}</span>
      <span className="min-w-0 flex-1 whitespace-pre-line break-words font-medium">
        {valor.trim() || "—"}
      </span>
    </div>
  );
}
