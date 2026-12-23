import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Check, Loader2, Lock, Wallet } from "lucide-react";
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
  cajaDelDia,
  cerrarCaja,
  hoyISO,
  listarCierres,
  METODOS,
  soles,
  verFecha,
  type CajaMetodo,
  type CierreCaja,
} from "@/lib/db";
import { cn } from "@/lib/utils";

const conteosVacios = () =>
  Object.fromEntries(METODOS.map((m) => [m.valor, ""])) as Record<string, string>;

export default function Caja({ onCerrada }: { onCerrada: () => void }) {
  const [fecha, setFecha] = useState(hoyISO());
  const [montoInicial, setMontoInicial] = useState("0");
  const [conteos, setConteos] = useState<Record<string, string>>(conteosVacios);
  const [observaciones, setObservaciones] = useState("");

  const [cobros, setCobros] = useState<CajaMetodo[]>([]);
  const [cierres, setCierres] = useState<CierreCaja[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargarCobros = useCallback(async (dia: string) => {
    try {
      setCobros(await cajaDelDia(dia));
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo leer la caja del día.");
    }
  }, []);

  useEffect(() => {
    listarCierres()
      .then(setCierres)
      .catch((e: Error) => setError(e.message))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => {
    void cargarCobros(fecha);
  }, [fecha, cargarCobros]);

  const sistemaPorMetodo = useMemo(() => {
    const mapa: Record<string, number> = {};
    for (const m of METODOS) mapa[m.valor] = 0;
    for (const c of cobros) mapa[c.metodo] = Number(c.total);
    return mapa;
  }, [cobros]);

  const fondo = Number(montoInicial) || 0;
  const totalVentas = METODOS.reduce((s, m) => s + sistemaPorMetodo[m.valor], 0);
  const totalSistema = totalVentas + fondo;
  const totalContado = METODOS.reduce((s, m) => s + (Number(conteos[m.valor]) || 0), 0);
  const diferenciaTotal = totalContado - totalSistema;

  const cierreDelDia = cierres.find((c) => c.fecha === fecha && c.estado === "cerrado");
  const sinConteo = totalContado <= 0;

  function esperado(metodo: string) {
    return sistemaPorMetodo[metodo] + (metodo === "efectivo" ? fondo : 0);
  }

  async function cerrar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);

    if (totalContado <= 0) {
      setError("Escribe al menos el efectivo contado en el cajón.");
      return;
    }

    setGuardando(true);
    try {
      const resultado = await cerrarCaja({
        fecha,
        montoInicial: fondo,
        conteos,
        observaciones,
      });
      setAviso(
        `Caja del ${verFecha(resultado.fecha)} cerrada. Sistema ${soles(
          resultado.total_sistema,
        )} · contado ${soles(resultado.total_contado)} · diferencia ${soles(
          resultado.diferencia,
        )}.`,
      );
      setCierres(await listarCierres());
      setConteos(conteosVacios());
      setObservaciones("");
      onCerrada();
    } catch (falla) {
      setError(falla instanceof Error ? falla.message : "No se pudo cerrar la caja.");
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Leyendo la caja…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span className="leading-snug">{error}</span>
        </div>
      )}
      {aviso && (
        <div className="rounded-md border border-teal-600/30 bg-teal-600/10 px-3 py-2 text-sm text-teal-800 dark:text-teal-300">
          {aviso}
        </div>
      )}

      <form onSubmit={cerrar} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cierre del día</CardTitle>
            <CardDescription>
              Compara lo que el sistema cobró por cada método contra lo que hay realmente en caja.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fecha-caja">Fecha</Label>
              <Input
                id="fecha-caja"
                type="date"
                max={hoyISO()}
                value={fecha}
                onChange={(e) => {
                  setFecha(e.target.value);
                  setAviso(null);
                  setConteos(conteosVacios());
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fondo">Fondo inicial en el cajón (S/)</Label>
              <Input
                id="fondo"
                type="number"
                min="0"
                step="0.01"
                value={montoInicial}
                onChange={(e) => setMontoInicial(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                El sencillo con el que se abrió el día. Se suma al efectivo esperado.
              </p>
            </div>
          </CardContent>
        </Card>

        {cierreDelDia ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-2 py-6">
              <p className="flex items-center gap-2 text-sm font-medium">
                <Lock className="size-4" /> La caja del {verFecha(fecha)} ya está cerrada.
              </p>
              <p className="text-sm text-muted-foreground">
                Sistema {soles(cierreDelDia.cierre_caja_detalle.reduce((s, d) => s + Number(d.monto_sistema), 0))}{" "}
                · contado{" "}
                {soles(cierreDelDia.cierre_caja_detalle.reduce((s, d) => s + Number(d.monto_contado), 0))}.
                Elige otra fecha para cerrar.
              </p>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="overflow-hidden py-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-6">Método</TableHead>
                    <TableHead className="text-right">Sistema</TableHead>
                    <TableHead className="text-right">Esperado</TableHead>
                    <TableHead className="w-36 text-right">Contado</TableHead>
                    <TableHead className="pr-6 text-right">Diferencia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {METODOS.map((m) => {
                    const contado = Number(conteos[m.valor]) || 0;
                    const dif = contado - esperado(m.valor);
                    return (
                      <TableRow key={m.valor}>
                        <TableCell className="pl-6 text-sm">
                          {m.etiqueta}
                          {m.valor === "efectivo" && fondo > 0 && (
                            <span className="block text-xs text-muted-foreground">
                              Incluye {soles(fondo)} de fondo inicial
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums text-muted-foreground">
                          {soles(sistemaPorMetodo[m.valor])}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {soles(esperado(m.valor))}
                        </TableCell>
                        <TableCell className="text-right">
                          <Input
                            aria-label={`Contado de ${m.etiqueta}`}
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-8 text-right"
                            value={conteos[m.valor]}
                            onChange={(e) =>
                              setConteos((cs) => ({ ...cs, [m.valor]: e.target.value }))
                            }
                          />
                        </TableCell>
                        <TableCell
                          className={cn(
                            "pr-6 text-right text-sm tabular-nums",
                            contado > 0 && dif !== 0 && "font-medium",
                            contado > 0 && dif < 0 && "text-destructive",
                            contado > 0 &&
                              dif > 0 &&
                              "text-amber-700 dark:text-amber-400",
                          )}
                        >
                          {contado > 0 ? soles(dif) : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>

            <div className="grid gap-4 sm:grid-cols-3">
              {[
                { etiqueta: "Cobrado por el sistema", valor: soles(totalVentas), detalle: "Solo ventas del día" },
                {
                  etiqueta: "Total contado",
                  valor: soles(totalContado),
                  detalle: fondo > 0 ? `Incluye ${soles(fondo)} de fondo` : "Sin fondo inicial",
                },
                {
                  etiqueta: "Diferencia",
                  valor: sinConteo ? "—" : soles(diferenciaTotal),
                  detalle: sinConteo ? "Escribe lo contado en cada método" : "Contado menos esperado",
                  alerta: !sinConteo && Math.abs(diferenciaTotal) > 0.009,
                },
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

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Observaciones</CardTitle>
                <CardDescription>
                  Si hay diferencia, anota la explicación (vuelto, propina, error de cobro).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  rows={2}
                  placeholder="Faltó S/ 10 por un vuelto entregado de más."
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                />
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" disabled={guardando}>
                    {guardando ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Wallet className="size-4" />
                    )}
                    {guardando ? "Cerrando…" : "Cerrar caja del día"}
                  </Button>
                  <p className="self-center text-xs text-muted-foreground">
                    Después de cerrar, esa fecha queda bloqueada.
                  </p>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </form>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cierres anteriores</CardTitle>
          <CardDescription>Histórico de cierres de caja.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {cierres.length === 0 ? (
            <p className="px-6 py-6 text-center text-sm text-muted-foreground">
              Todavía no se cerró ninguna caja.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Fecha</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Sistema</TableHead>
                  <TableHead className="text-right">Contado</TableHead>
                  <TableHead className="pr-6 text-right">Diferencia</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cierres.map((c) => {
                  const detalle = c.cierre_caja_detalle ?? [];
                  const sistema = detalle.reduce((s, d) => s + Number(d.monto_sistema), 0);
                  const contado = detalle.reduce((s, d) => s + Number(d.monto_contado), 0);
                  const dif = contado - sistema;
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="pl-6 text-sm">{verFecha(c.fecha)}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            c.estado === "cerrado"
                              ? "border-teal-500/30 bg-teal-500/10 font-normal text-teal-700 dark:text-teal-300"
                              : "font-normal"
                          }
                        >
                          {c.estado === "cerrado" ? "Cerrada" : "Abierta"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {soles(sistema)}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">
                        {soles(contado)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "pr-6 text-right text-sm tabular-nums",
                          Math.abs(dif) > 0.009 && "font-medium text-destructive",
                        )}
                      >
                        {Math.abs(dif) <= 0.009 ? (
                          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                            <Check className="size-3.5" /> Cuadra
                          </span>
                        ) : (
                          soles(dif)
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
