import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  User,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HojaTicketEquipo } from "@/components/hojas-impresion";
import { EtiquetaImpresion, urlEquipo, useQr } from "@/components/qr-equipo";
import {
  archivoFichaEquipo,
  construirFichaEquipo,
  pdfFichaEquipo,
} from "@/lib/documentos";
import { useImpresion } from "@/lib/imprimir";
import { descargarPdf } from "@/lib/pdf";
import { esDemo } from "@/lib/supabase";
import {
  diasHasta,
  estadoInfo,
  garantiasDelEquipo,
  obtenerEquipoPorToken,
  ordenesDelEquipo,
  soles,
  tipoEquipo,
  verFecha,
  type EquipoDetalle,
  type Garantia,
  type OrdenLista,
} from "@/lib/db";
import { cn } from "@/lib/utils";

export default function Equipo({
  token,
  onAbrirGuia,
  onVolver,
}: {
  token: string;
  onAbrirGuia: (id: string) => void;
  onVolver: () => void;
}) {
  const [equipo, setEquipo] = useState<EquipoDetalle | null>(null);
  const [ordenes, setOrdenes] = useState<OrdenLista[]>([]);
  const [garantias, setGarantias] = useState<Garantia[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorFicha, setErrorFicha] = useState<string | null>(null);

  const imagenQr = useQr(urlEquipo(token));
  const { hoja, imprimir } = useImpresion();

  useEffect(() => {
    let vigente = true;
    setCargando(true);

    obtenerEquipoPorToken(token)
      .then(async (eq) => {
        if (!vigente) return;
        if (!eq) {
          setError("El QR no corresponde a ningún equipo registrado.");
          return;
        }
        setEquipo(eq);
        const [os, gs] = await Promise.all([ordenesDelEquipo(eq.id), garantiasDelEquipo(eq.id)]);
        if (!vigente) return;
        setOrdenes(os);
        setGarantias(gs);
      })
      .catch((e: Error) => vigente && setError(e.message))
      .finally(() => vigente && setCargando(false));

    return () => {
      vigente = false;
    };
  }, [token]);

  if (cargando) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Buscando el equipo…
      </div>
    );
  }

  if (!equipo) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
          <ArrowLeft className="size-4" /> Volver
        </Button>
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          {error ?? "No se encontró el equipo."}
        </div>
      </div>
    );
  }

  const cli = equipo.clientes;
  const cliente = cli?.nombre ?? "Sin cliente";
  const url = urlEquipo(token);
  const ficha = construirFichaEquipo(equipo, ordenes, garantias, url);

  function bajarFicha() {
    setErrorFicha(null);
    try {
      let qr: { size: number; data: Uint8Array } | null = null;
      try {
        qr = QRCode.create(url, { errorCorrectionLevel: "M" }).modules;
      } catch {
        qr = null;
      }
      descargarPdf(pdfFichaEquipo(ficha, qr), archivoFichaEquipo(ficha));
    } catch (falla) {
      setErrorFicha(falla instanceof Error ? falla.message : "No se pudo generar el PDF.");
    }
  }

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onVolver} className="-ml-2">
        <ArrowLeft className="size-4" /> Volver
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted-foreground">{equipo.codigo}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">
            {tipoEquipo[equipo.tipo] ?? equipo.tipo}
            {[equipo.marca, equipo.modelo].filter(Boolean).length > 0 &&
              ` · ${[equipo.marca, equipo.modelo].filter(Boolean).join(" ")}`}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {ordenes.length} guía{ordenes.length === 1 ? "" : "s"} registrada
            {ordenes.length === 1 ? "" : "s"} · serie {equipo.numero_serie ?? "no registrada"}
          </p>
        </div>
        {ordenes.length > 1 && (
          <Badge variant="outline" className="border-amber-500/30 bg-amber-500/10 font-medium text-amber-700 dark:text-amber-300">
            Equipo recurrente: volvió {ordenes.length - 1} vez/veces
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <User className="size-4 text-muted-foreground" /> Propietario
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{cliente}</p>
              <p className="text-muted-foreground">{cli?.numero_documento ?? "—"}</p>
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Phone className="size-3.5" />
                {cli?.telefono ?? "Sin teléfono"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <QrCode className="size-4 text-muted-foreground" /> Etiqueta del equipo
              </CardTitle>
              <CardDescription>
                Se pega en el equipo. Al escanearla se abre este historial.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {imagenQr ? (
                <img
                  src={imagenQr}
                  alt={`QR del equipo ${equipo.codigo}`}
                  className="mx-auto size-40 rounded-md border bg-white p-2"
                />
              ) : (
                <div className="mx-auto flex size-40 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
                  Generando QR…
                </div>
              )}
              <p className="break-all text-center font-mono text-[10px] text-muted-foreground">
                {url}
              </p>
              <Button variant="outline" className="w-full" onClick={() => imprimir("etiqueta")}>
                <Printer className="size-4" /> Imprimir etiqueta
              </Button>
              {esDemo && (
                <p className="text-[11px] leading-snug text-muted-foreground">
                  Modo demostración: el QR de los equipos de ejemplo abre esta ficha desde
                  cualquier celular. Los equipos creados en este navegador solo guardan sus datos
                  aquí hasta conectar Supabase.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="size-4 text-muted-foreground" /> Ficha del equipo
              </CardTitle>
              <CardDescription>
                Toda esta ficha (datos del equipo, propietario, historial de servicio, garantías y
                QR) para imprimir en ticketera o guardar en PDF.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {errorFicha && (
                <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                  <span className="leading-snug">{errorFicha}</span>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => imprimir("ficha-ticket")}
                >
                  <Printer className="size-4" /> Imprimir ticketera
                </Button>
                <Button type="button" onClick={bajarFicha}>
                  <Download className="size-4" /> Descargar PDF
                </Button>
              </div>
              <p className="text-[11px] leading-snug text-muted-foreground">
                La impresión ticketera sale en rollo de 80 mm; el PDF se descarga en hoja A4.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Historial de servicio</CardTitle>
              <CardDescription>Todas las veces que este equipo pasó por el taller.</CardDescription>
            </CardHeader>
            <CardContent>
              {ordenes.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Todavía no tiene guías registradas.
                </p>
              ) : (
                <ul className="divide-y">
                  {ordenes.map((o) => {
                    const est = estadoInfo(o.estado);
                    return (
                      <li key={o.id}>
                        <button
                          onClick={() => onAbrirGuia(o.id)}
                          className="flex w-full items-center gap-3 py-3 text-left transition-colors hover:bg-muted/50"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-medium">{o.numero}</span>
                              <Badge variant="outline" className={cn("font-medium", est.clase)}>
                                <span className={cn("mr-1.5 size-1.5 rounded-full", est.punto)} />
                                {est.etiqueta}
                              </Badge>
                            </div>
                            <p className="mt-1 truncate text-sm">{o.servicios?.nombre ?? "—"}</p>
                            <p className="text-xs text-muted-foreground">
                              {verFecha(o.fecha_ingreso)}
                              {o.perfiles?.nombre_completo ? ` · ${o.perfiles.nombre_completo}` : ""}
                              {o.precio_servicio > 0 ? ` · ${soles(o.precio_servicio)}` : ""}
                            </p>
                          </div>
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-muted-foreground" /> Garantías
              </CardTitle>
            </CardHeader>
            <CardContent>
              {garantias.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">
                  Este equipo no tiene garantías abiertas.
                </p>
              ) : (
                <ul className="space-y-2">
                  {garantias.map((g) => {
                    const dias = diasHasta(g.fecha_fin) ?? 0;
                    return (
                      <li
                        key={g.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">{g.guia ?? "Venta"}</p>
                          <p className="text-xs text-muted-foreground">
                            {verFecha(g.fecha_inicio)} → {verFecha(g.fecha_fin)}
                          </p>
                        </div>
                        {g.estado_calculado === "vencida" ? (
                          <Badge variant="outline" className="border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300">
                            Vencida
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300">
                            {dias === 0 ? "Vence hoy" : `Quedan ${dias} días`}
                          </Badge>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {hoja === "etiqueta" && (
        <EtiquetaImpresion
          codigo={equipo.codigo}
          tipo={tipoEquipo[equipo.tipo] ?? equipo.tipo}
          cliente={cliente}
          token={token}
        />
      )}
      {hoja === "ficha-ticket" && <HojaTicketEquipo ficha={ficha} />}
    </div>
  );
}
