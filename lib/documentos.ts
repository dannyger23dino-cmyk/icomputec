import {
  diasHasta,
  estadoInfo,
  soles,
  tipoEquipo,
  verFecha,
  verFechaHora,
  type EquipoDetalle,
  type Garantia,
  type InformeTecnico,
  type OrdenDetalle,
  type OrdenLista,
  type RepuestoOrden,
} from "@/lib/db";
import { DocumentoPdf, type TamanoPdf } from "@/lib/pdf";

export const CARACTERISTICAS_EQUIPO: {
  campo:
    | "procesador"
    | "memoria"
    | "almacenamiento"
    | "placa_madre"
    | "pantalla"
    | "lector_optico"
    | "bateria"
    | "adaptador";
  etiqueta: string;
}[] = [
  { campo: "procesador", etiqueta: "Procesador" },
  { campo: "memoria", etiqueta: "Memoria RAM" },
  { campo: "almacenamiento", etiqueta: "SSD / HDD" },
  { campo: "placa_madre", etiqueta: "Placa madre" },
  { campo: "pantalla", etiqueta: "Pantalla" },
  { campo: "lector_optico", etiqueta: "Lector óptico" },
  { campo: "bateria", etiqueta: "Batería" },
  { campo: "adaptador", etiqueta: "Adaptador" },
];

export type Diagnostico = {
  numeroGuia: string;
  fechaIngreso: string;
  cliente: { nombre: string; documento: string; telefono: string };
  equipo: { codigo: string; tipo: string; tipoTexto: string; marca: string; modelo: string; serie: string };
  caracteristicas: { etiqueta: string; valor: string }[];
  defectosReportados: string;
  defectosEncontrados: string;
  solucion: string;
  tecnico: string;
  garantiaDias: number;
  precio: number;
  repuestos: { descripcion: string; cantidad: number; subtotal: number }[];
  total: number;
};

export function construirDiagnostico(
  orden: OrdenDetalle,
  ajustes: {
    encontrados?: string;
    solucion?: string;
    precio?: number;
    garantia?: number;
    repuestos?: RepuestoOrden[];
  } = {},
): Diagnostico {
  const eq = orden.equipos;
  const cli = eq?.clientes ?? null;
  const precio = ajustes.precio ?? Number(orden.precio_servicio);
  const garantia = ajustes.garantia ?? Number(orden.garantia_dias);
  const repuestos = (ajustes.repuestos ?? []).map((r) => ({
    descripcion: r.productos?.nombre ?? "Repuesto",
    cantidad: r.cantidad,
    subtotal: r.cantidad * Number(r.precio_unitario),
  }));
  const totalRepuestos = repuestos.reduce((s, r) => s + r.subtotal, 0);

  return {
    numeroGuia: orden.numero,
    fechaIngreso: orden.fecha_ingreso,
    cliente: {
      nombre: cli?.nombre ?? "Sin cliente",
      documento: cli ? `${cli.tipo_documento} ${cli.numero_documento}` : "—",
      telefono: cli?.telefono ?? "Sin teléfono",
    },
    equipo: {
      codigo: eq?.codigo ?? "—",
      tipo: eq?.tipo ?? "",
      tipoTexto: eq ? (tipoEquipo[eq.tipo] ?? eq.tipo) : "—",
      marca: eq?.marca ?? "",
      modelo: eq?.modelo ?? "",
      serie: eq?.numero_serie ?? "",
    },
    caracteristicas: CARACTERISTICAS_EQUIPO.map((c) => ({
      etiqueta: c.etiqueta,
      valor: ((orden[c.campo] as string | null) ?? "").trim(),
    })).filter((c) => c.valor),
    defectosReportados: orden.defectos_reportados ?? "",
    defectosEncontrados: ajustes.encontrados ?? orden.defectos_encontrados ?? "",
    solucion: ajustes.solucion ?? orden.solucion ?? "",
    tecnico: orden.perfiles?.nombre_completo ?? "Sin asignar",
    garantiaDias: garantia,
    precio,
    repuestos,
    total: precio + totalRepuestos,
  };
}

export const archivoDiagnostico = (d: Diagnostico, tamano: TamanoPdf) =>
  `Diagnostico-${d.numeroGuia}-${tamano}.pdf`;

export function pdfDiagnostico(d: Diagnostico, tamano: TamanoPdf): Uint8Array {
  const doc = new DocumentoPdf({
    tamano,
    titulo: `Diagnóstico técnico · Guía ${d.numeroGuia}`,
    archivo: archivoDiagnostico(d, tamano),
  });

  doc.marca("ICOMPUTEC · Servicio técnico");
  doc.titulo("DIAGNÓSTICO TÉCNICO");
  doc.subtitulo(`Guía ${d.numeroGuia} · Ingreso ${verFecha(d.fechaIngreso)}`);
  doc.regla();

  doc.seccion("Datos del cliente");
  doc.fila("Nombre", d.cliente.nombre);
  doc.fila("Documento", d.cliente.documento);
  doc.fila("Teléfono", d.cliente.telefono);

  doc.seccion("Datos del equipo");
  doc.fila("Código", d.equipo.codigo);
  doc.fila("Tipo", d.equipo.tipoTexto);
  doc.fila("Marca", d.equipo.marca);
  doc.fila("Modelo", d.equipo.modelo);
  doc.fila("N.º de serie", d.equipo.serie);

  if (tamano === "A4" && d.caracteristicas.length > 0) {
    doc.seccion("Características al ingreso");
    for (const c of d.caracteristicas) doc.fila(c.etiqueta, c.valor);
  }

  doc.seccion("Defectos reportados");
  doc.parrafo(d.defectosReportados);

  doc.seccion("Diagnóstico");
  doc.parrafo(d.defectosEncontrados);

  doc.seccion("Solución aplicada");
  doc.parrafo(d.solucion);

  doc.seccion("Cierre");
  doc.fila("Técnico", d.tecnico);
  doc.fila("Garantía", `${d.garantiaDias} días`);
  doc.fila("Precio del servicio", soles(d.precio));
  if (tamano === "A4") {
    for (const r of d.repuestos) {
      doc.fila("Repuesto", `${r.cantidad} × ${r.descripcion} — ${soles(r.subtotal)}`);
    }
  }
  if (d.repuestos.length > 0) {
    doc.fila("Total a cobrar", soles(d.total));
  }

  doc.bloqueFirma(d.tecnico);

  return doc.generar();
}

export const archivoInforme = (inf: InformeTecnico) => `Informe-${inf.numero}.pdf`;

export function pdfInforme(inf: InformeTecnico): Uint8Array {
  const doc = new DocumentoPdf({
    tamano: "A4",
    titulo: `Informe técnico ${inf.numero}`,
    archivo: archivoInforme(inf),
  });

  doc.marca("ICOMPUTEC · Servicio técnico");
  doc.titulo("INFORME TÉCNICO");
  const subtitulo = [inf.numero, verFechaHora(inf.creado_en)];
  if (inf.orden_numero) subtitulo.push(`Guía ${inf.orden_numero}`);
  doc.subtitulo(subtitulo.join(" · "));
  doc.regla();

  doc.seccion("Datos del cliente");
  doc.fila("Nombre", inf.cliente_nombre);
  doc.fila("Documento", inf.cliente_documento ?? "");
  doc.fila("Teléfono", inf.cliente_telefono ?? "");

  doc.seccion("Datos del equipo");
  doc.fila("Código", inf.equipo_codigo ?? "");
  doc.fila("Tipo", inf.equipo_tipo ? (tipoEquipo[inf.equipo_tipo] ?? inf.equipo_tipo) : "");
  doc.fila("Marca", inf.equipo_marca ?? "");
  doc.fila("Modelo", inf.equipo_modelo ?? "");
  doc.fila("N.º de serie", inf.equipo_serie ?? "");

  doc.seccion("Defectos reportados");
  doc.parrafo(inf.defectos_reportados ?? "");

  doc.seccion("Solución");
  doc.etiqueta("DIAGNÓSTICO");
  doc.parrafo(inf.diagnostico ?? "");
  doc.salto(4);
  doc.etiqueta("SOLUCIÓN APLICADA");
  doc.parrafo(inf.solucion);

  doc.seccion("Responsable");
  doc.fila("Técnico responsable", inf.tecnico ?? "");
  if (inf.garantia_dias) doc.fila("Garantía", `${inf.garantia_dias} días`);

  doc.bloqueFirma(inf.tecnico ?? "");

  return doc.generar();
}

export type FichaEquipo = {
  codigo: string;
  tipo: string;
  tipoTexto: string;
  marca: string;
  modelo: string;
  serie: string;
  cliente: { nombre: string; documento: string; telefono: string };
  ordenes: {
    numero: string;
    estado: string;
    fecha: string;
    servicio: string;
    tecnico: string;
    precio: number;
  }[];
  garantias: { titulo: string; desde: string; hasta: string; estado: string }[];
  url: string;
};

export function construirFichaEquipo(
  equipo: EquipoDetalle,
  ordenes: OrdenLista[],
  garantias: Garantia[],
  url: string,
): FichaEquipo {
  const cli = equipo.clientes;
  return {
    codigo: equipo.codigo,
    tipo: equipo.tipo,
    tipoTexto: tipoEquipo[equipo.tipo] ?? equipo.tipo,
    marca: equipo.marca ?? "",
    modelo: equipo.modelo ?? "",
    serie: equipo.numero_serie ?? "",
    cliente: {
      nombre: cli?.nombre ?? "Sin cliente",
      documento: cli ? `${cli.tipo_documento} ${cli.numero_documento}` : "—",
      telefono: cli?.telefono ?? "Sin teléfono",
    },
    ordenes: ordenes.map((o) => ({
      numero: o.numero,
      estado: estadoInfo(o.estado).etiqueta,
      fecha: verFecha(o.fecha_ingreso),
      servicio: o.servicios?.nombre ?? "—",
      tecnico: o.perfiles?.nombre_completo ?? "",
      precio: Number(o.precio_servicio) || 0,
    })),
    garantias: garantias.map((g) => {
      const dias = diasHasta(g.fecha_fin) ?? 0;
      const estado =
        g.estado_calculado === "vencida"
          ? "Vencida"
          : dias === 0
            ? "Vence hoy"
            : `Quedan ${dias} días`;
      return {
        titulo: g.guia ?? "Venta",
        desde: verFecha(g.fecha_inicio),
        hasta: verFecha(g.fecha_fin),
        estado,
      };
    }),
    url,
  };
}

export const archivoFichaEquipo = (f: FichaEquipo) => `Ficha-${f.codigo}.pdf`;

export function pdfFichaEquipo(
  f: FichaEquipo,
  qr: { size: number; data: Uint8Array } | null = null,
): Uint8Array {
  const doc = new DocumentoPdf({
    tamano: "A4",
    titulo: `Ficha del equipo ${f.codigo}`,
    archivo: archivoFichaEquipo(f),
  });

  doc.marca("ICOMPUTEC · Servicio técnico");
  doc.titulo("FICHA DEL EQUIPO");
  doc.subtitulo(`Código ${f.codigo}${f.serie ? ` · Serie ${f.serie}` : ""}`);
  doc.regla();

  doc.seccion("Datos del equipo");
  doc.fila("Código", f.codigo);
  doc.fila("Tipo", f.tipoTexto);
  doc.fila("Marca", f.marca);
  doc.fila("Modelo", f.modelo);
  doc.fila("N.º de serie", f.serie);

  doc.seccion("Propietario");
  doc.fila("Nombre", f.cliente.nombre);
  doc.fila("Documento", f.cliente.documento);
  doc.fila("Teléfono", f.cliente.telefono);

  doc.seccion("Historial de servicio");
  if (f.ordenes.length === 0) {
    doc.parrafo("Todavía no tiene guías registradas.");
  } else {
    for (const o of f.ordenes) {
      const detalle = [o.estado, o.servicio, `Ingreso ${o.fecha}`];
      if (o.tecnico) detalle.push(o.tecnico);
      if (o.precio > 0) detalle.push(soles(o.precio));
      doc.fila(o.numero, detalle.join(" · "));
    }
  }

  doc.seccion("Garantías");
  if (f.garantias.length === 0) {
    doc.parrafo("Este equipo no tiene garantías abiertas.");
  } else {
    for (const g of f.garantias) {
      doc.fila(g.titulo, `${g.desde} → ${g.hasta} · ${g.estado}`);
    }
  }

  doc.seccion("Código QR");
  if (qr) {
    doc.codigoQr(qr, 118, f.url, "Escanee para abrir la ficha del equipo");
  } else {
    doc.parrafo(f.url);
  }

  return doc.generar();
}
