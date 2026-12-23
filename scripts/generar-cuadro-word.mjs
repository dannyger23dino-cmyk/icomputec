/* Genera el cuadro de operaciones y funciones en formato Word (.docx),
   sin librerías externas: OOXML + ZIP (método store).
   Uso: ELECTRON_RUN_AS_NODE=1 "/d/Qoder/Qoder.exe" scripts/generar-cuadro-word.mjs */

import { writeFileSync } from "node:fs";
import { join } from "node:path";

const SALIDA = join(process.cwd(), "Cuadro de operaciones y funciones - ICOMPUTEC.docx");

const OPS = [
  {
    codigo: "OP-00",
    nombre: "Acceso al sistema",
    filas: [
      ["FN-00.01", "Iniciar sesión con correo y contraseña", "Todos"],
      ["FN-00.02", "Cargar perfil y rol del usuario (administrador, técnico, recepción)", "Todos"],
      ["FN-00.03", "Mostrar el menú según el rol (Ventas y caja e Indicadores solo admin/recepción)", "Todos"],
      ["FN-00.04", "Cerrar sesión", "Todos"],
    ],
  },
  {
    codigo: "OP-01",
    nombre: "Panel",
    filas: [
      ["FN-01.01", "Ver equipos en taller, listos para entrega, atrasadas y entregadas del mes", "Todos"],
      ["FN-01.02", "Ver las últimas cinco guías con su estado", "Todos"],
      ["FN-01.03", "Accesos directos a los módulos", "Todos"],
      ["FN-01.04", "Ir a guías de servicio", "Todos"],
    ],
  },
  {
    codigo: "OP-02",
    nombre: "Guías de servicio",
    filas: [
      ["FN-02.01", "Buscar por número de guía, cliente, DNI o código de equipo", "Todos"],
      ["FN-02.02", "Registrar guía con cliente nuevo o ya registrado (DNI, RUC, CE, pasaporte)", "Todos"],
      ["FN-02.03", "Registrar equipo nuevo o elegir uno ya atendido (tipo, serie, marca, modelo)", "Todos"],
      ["FN-02.04", "Asignar servicio, técnico, fecha de compromiso, precio y días de garantía", "Todos"],
      ["FN-02.05", "Registrar características del equipo, defectos reportados y observaciones", "Todos"],
      ["FN-02.06", "Ver el detalle completo de la guía y sus totales", "Todos"],
      ["FN-02.07", "Guardar diagnóstico, solución y defectos encontrados", "Admin y técnico"],
      ["FN-02.08", "Agregar o quitar repuestos (descuenta stock y registra kardex)", "Todos"],
      ["FN-02.09", "Cambiar estado con comentario y guardarlo en la línea de tiempo", "Todos"],
      ["FN-02.10", "Ver la línea de tiempo de estados", "Todos"],
      ["FN-02.11", "Abrir la ficha del equipo, ver su QR e imprimir la etiqueta", "Todos"],
    ],
  },
  {
    codigo: "OP-03",
    nombre: "Tablero del taller",
    filas: [
      ["FN-03.01", "Ver las guías en seis columnas por estado", "Todos"],
      ["FN-03.02", "Ver el contador en taller y la alerta de atrasadas", "Todos"],
      ["FN-03.03", "Arrastrar una tarjeta a otra columna para cambiar el estado", "Todos"],
      ["FN-03.04", "Filtrar “Solo mis guías”", "Todos"],
      ["FN-03.05", "Abrir la guía desde la tarjeta", "Todos"],
      ["FN-03.06", "Actualizar el tablero", "Todos"],
    ],
  },
  {
    codigo: "OP-04",
    nombre: "Garantías",
    filas: [
      ["FN-04.01", "Abrir la garantía automáticamente al entregar una guía, con los días registrados", "Todos"],
      ["FN-04.02", "Ver contadores de vigentes, por vencer (15 días) y vencidas", "Todos"],
      ["FN-04.03", "Filtrar la lista por estado", "Todos"],
      ["FN-04.04", "Ver cliente, equipo, guía, inicio, vencimiento y cobertura", "Todos"],
      ["FN-04.05", "Abrir la guía o la ficha del equipo desde la garantía", "Todos"],
    ],
  },
  {
    codigo: "OP-05",
    nombre: "Inventario",
    filas: [
      ["FN-05.01", "Ver productos activos, bajo mínimo, valor del inventario y sin rotación (90 días)", "Todos"],
      ["FN-05.02", "Buscar por nombre, SKU o marca", "Todos"],
      ["FN-05.03", "Filtrar todos, bajo mínimo o sin rotación", "Todos"],
      ["FN-05.04", "Registrar producto con precio, stock mínimo y control por cantidad o por serie", "Admin y recepción"],
      ["FN-05.05", "Editar datos y precio del producto", "Admin y recepción"],
      ["FN-05.06", "Ajustar stock manualmente con motivo", "Admin y recepción"],
      ["FN-05.07", "Ver el kardex con entradas, salidas, origen y usuario", "Todos"],
      ["FN-05.08", "Ver las unidades por número de serie", "Todos"],
      ["FN-05.09", "Registrar compra a proveedor (existente o nuevo) con líneas y costos", "Admin y recepción"],
      ["FN-05.10", "Descontar stock automáticamente al usar un repuesto en una guía", "Sistema"],
    ],
  },
  {
    codigo: "OP-06",
    nombre: "Ventas y caja",
    filas: [
      ["FN-06.01", "Registrar venta de mostrador (producto, servicio u otro manual)", "Admin y recepción"],
      ["FN-06.02", "Elegir el número de serie cuando el producto se controla por serie", "Admin y recepción"],
      ["FN-06.03", "Cobrar una reparación desde una guía terminada", "Admin y recepción"],
      ["FN-06.04", "Registrar uno o varios pagos con método, monto y referencia", "Admin y recepción"],
      ["FN-06.05", "Dejar saldo pendiente con fecha de pago (cuenta por cobrar)", "Admin y recepción"],
      ["FN-06.06", "Crear cotización con dos o tres opciones y sus ítems", "Admin y recepción"],
      ["FN-06.07", "Agregar validez, notas y condiciones de garantía a la cotización", "Admin y recepción"],
      ["FN-06.08", "Cambiar el estado de la cotización (enviada, aceptada o rechazada)", "Admin y recepción"],
      ["FN-06.09", "Consultar ventas y cuentas por cobrar, con vencimientos", "Admin y recepción"],
      ["FN-06.10", "Cerrar la caja del día por método, con fondo inicial, contado y diferencia", "Admin y recepción"],
      ["FN-06.11", "Consultar cierres anteriores", "Admin y recepción"],
      ["FN-06.12", "Consultar la lista de precios por servicio", "Admin y recepción"],
    ],
  },
  {
    codigo: "OP-07",
    nombre: "Indicadores",
    filas: [
      ["FN-07.01", "Ver ingresos facturados, cobrado, ventas registradas y ticket promedio", "Admin y recepción"],
      ["FN-07.02", "Filtrar por este mes, trimestre o año", "Admin y recepción"],
      ["FN-07.03", "Ver el gráfico de ingresos de los últimos doce meses", "Admin y recepción"],
      ["FN-07.04", "Ver los servicios más solicitados del período", "Admin y recepción"],
      ["FN-07.05", "Ver el porcentaje de entregas dentro del plazo", "Admin y recepción"],
      ["FN-07.06", "Ver los equipos que vuelven (más de una guía)", "Admin y recepción"],
    ],
  },
  {
    codigo: "OP-08",
    nombre: "Ficha del equipo por QR",
    filas: [
      ["FN-08.01", "Abrir la ficha escaneando el QR del equipo", "Todos"],
      ["FN-08.02", "Ver propietario, documento, teléfono y datos del equipo", "Todos"],
      ["FN-08.03", "Ver el historial de servicio del equipo", "Todos"],
      ["FN-08.04", "Ver las garantías del equipo", "Todos"],
      ["FN-08.05", "Marcar “Equipo recurrente” cuando vuelve más de una vez", "Sistema"],
      ["FN-08.06", "Imprimir la etiqueta con el QR", "Todos"],
    ],
  },
];

const totalFunciones = OPS.reduce((n, op) => n + op.filas.length, 0);

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const run = (texto, { bold = false, color = null, size = 19, font = "Calibri" } = {}) =>
  `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${
    bold ? "<w:b/>" : ""
  }${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(
    texto,
  )}</w:t></w:r>`;

const parrafo = (runs, { align = null, before = 0, after = 0, line = 240, keep = false } = {}) =>
  `<w:p><w:pPr>${keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>${
    align ? `<w:jc w:val="${align}"/>` : ""
  }</w:pPr>${runs}</w:p>`;

const celda = (texto, ancho, { header = false, zebra = false } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${
    header ? '<w:shd w:val="clear" w:color="auto" w:fill="0F766E"/>' : zebra ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F8F7"/>' : ""
  }</w:tcPr>${parrafo(
    run(texto, header ? { bold: true, color: "FFFFFF", size: 18 } : { size: 19 }),
  )}</w:tc>`;

const ANCHOS = [1700, 8500];

const tabla = (filas) => {
  const bordes = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((lado) => `<w:${lado} w:val="single" w:sz="4" w:space="0" w:color="BFC9C6"/>`)
    .join("");

  const fila = (celdas, { header = false, zebra = false } = {}) =>
    `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${celdas
      .map((t, i) => celda(t, ANCHOS[i], { header, zebra }))
      .join("")}</w:tr>`;

  const cuerpo = filas
    .map((f, i) => fila(f.slice(0, 2), { zebra: i % 2 === 1 }))
    .join("");

  return `<w:tbl><w:tblPr><w:tblW w:w="10200" w:type="dxa"/><w:tblBorders>${bordes}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${ANCHOS.map(
    (w) => `<w:gridCol w:w="${w}"/>`,
  ).join("")}</w:tblGrid>${fila(["Código", "Función"], { header: true })}${cuerpo}</w:tbl>`;
};

const cuerpoDocumento = [
  parrafo(run("Cuadro de operaciones y funciones", { bold: true, color: "0F766E", size: 40 }), {
    after: 80,
  }),
  parrafo(
    run("Sistema de gestión de servicio técnico · ICOMPUTEC", { color: "4B5563", size: 22 }),
    { after: 40 },
  ),
  parrafo(
    run(
      `El sistema se organiza en ${OPS.length} operaciones (OP-00 a OP-08) y ${totalFunciones} funciones (FN-xx.yy). Cada fila indica el código y la función que cumple en el sistema.`,
      { color: "4B5563", size: 20 },
    ),
    { after: 260 },
  ),
  ...OPS.map(
    (op) =>
      parrafo(run(`${op.codigo} · ${op.nombre}`, { bold: true, color: "0F766E", size: 26 }), {
        before: 220,
        after: 80,
        keep: true,
      }) + tabla(op.filas),
  ),
].join("");

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:body>${cuerpoDocumento}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr></w:body>
</w:document>`;

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="es-PE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
</w:styles>`;

const settingsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:zoom w:percent="100"/>
<w:defaultTabStop w:val="708"/>
<w:characterSpacingControl w:val="doNotCompress"/>
<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>
<w:themeFontLang w:val="es-PE"/>
</w:settings>`;

const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${run(
  "ICOMPUTEC · Cuadro de operaciones y funciones · Página ",
  { color: "6B7280", size: 16 },
)}<w:r><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p>
</w:ftr>`;

const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

const relsRaiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

const relsDocumento = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`;

const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>Cuadro de operaciones y funciones - ICOMPUTEC</dc:title>
<dc:creator>ICOMPUTEC</dc:creator>
<cp:lastModifiedBy>ICOMPUTEC</cp:lastModifiedBy>
<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</dcterms:modified>
</cp:coreProperties>`;

const appXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
<Application>Microsoft Office Word</Application>
</Properties>`;

/* ---- ZIP (store) ---- */
const crcTabla = (() => {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  return tabla;
})();

const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTabla[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const ahora = new Date();
const dosHora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | Math.floor(ahora.getSeconds() / 2);
const dosFecha =
  ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();

const archivos = [
  ["[Content_Types].xml", contentTypes],
  ["_rels/.rels", relsRaiz],
  ["word/document.xml", documentXml],
  ["word/_rels/document.xml.rels", relsDocumento],
  ["word/styles.xml", stylesXml],
  ["word/settings.xml", settingsXml],
  ["word/footer1.xml", footerXml],
  ["docProps/core.xml", coreXml],
  ["docProps/app.xml", appXml],
].map(([nombre, contenido]) => {
  const datos = Buffer.from(contenido, "utf8");
  return { nombre: Buffer.from(nombre, "utf8"), datos, crc: crc32(datos) };
});

const partesLocales = [];
const partesCentrales = [];
let desplazamiento = 0;

for (const a of archivos) {
  const cabecera = Buffer.alloc(30);
  cabecera.writeUInt32LE(0x04034b50, 0);
  cabecera.writeUInt16LE(20, 4);
  cabecera.writeUInt16LE(0, 6);
  cabecera.writeUInt16LE(0, 8);
  cabecera.writeUInt16LE(dosHora, 10);
  cabecera.writeUInt16LE(dosFecha, 12);
  cabecera.writeUInt32LE(a.crc, 14);
  cabecera.writeUInt32LE(a.datos.length, 18);
  cabecera.writeUInt32LE(a.datos.length, 22);
  cabecera.writeUInt16LE(a.nombre.length, 26);
  cabecera.writeUInt16LE(0, 28);
  partesLocales.push(cabecera, a.nombre, a.datos);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt16LE(dosHora, 12);
  central.writeUInt16LE(dosFecha, 14);
  central.writeUInt32LE(a.crc, 16);
  central.writeUInt32LE(a.datos.length, 20);
  central.writeUInt32LE(a.datos.length, 24);
  central.writeUInt16LE(a.nombre.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(desplazamiento, 42);
  partesCentrales.push(central, a.nombre);

  desplazamiento += 30 + a.nombre.length + a.datos.length;
}

const centralBuf = Buffer.concat(partesCentrales);
const fin = Buffer.alloc(22);
fin.writeUInt32LE(0x06054b50, 0);
fin.writeUInt16LE(0, 4);
fin.writeUInt16LE(0, 6);
fin.writeUInt16LE(archivos.length, 8);
fin.writeUInt16LE(archivos.length, 10);
fin.writeUInt32LE(centralBuf.length, 12);
fin.writeUInt32LE(desplazamiento, 16);
fin.writeUInt16LE(0, 20);

const docx = Buffer.concat([...partesLocales, centralBuf, fin]);
writeFileSync(SALIDA, docx);
console.log("LISTO", SALIDA, docx.length, "bytes,", totalFunciones, "funciones,", OPS.length, "operaciones");
