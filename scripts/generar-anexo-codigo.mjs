/* Genera el anexo Word con el código fuente del sistema, agrupado por apartado.
   Sin librerías externas: OOXML + ZIP (método store).
   Uso: ELECTRON_RUN_AS_NODE=1 "/d/Qoder/Qoder.exe" scripts/generar-anexo-codigo.mjs */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const RAIZ = process.cwd();
const SALIDA = join(RAIZ, "Código fuente del sistema - ICOMPUTEC.docx");

const APARTADOS = [
  {
    codigo: "OP-00",
    nombre: "Acceso y estructura del sistema",
    descripcion:
      "Punto de entrada, conexión con la base de datos, sesión, perfiles, permisos y navegación entre apartados.",
    archivos: [
      ["src/main.tsx", "Monta la aplicación React y carga los estilos globales."],
      ["src/App.tsx", "Armazón del sistema: decide si muestra el acceso o el menú y abre cada apartado según el rol."],
      ["src/globals.css", "Estilos globales y colores del sistema (Tailwind)."],
      ["lib/supabase.ts", "Crea la conexión con Supabase a partir de las variables de entorno."],
      ["lib/auth.ts", "Lee la sesión y el perfil, inicia y cierra sesión y define los permisos por rol."],
      ["screens/Login.tsx", "Pantalla de acceso con correo y contraseña."],
    ],
  },
  {
    codigo: "OP-01",
    nombre: "Panel",
    descripcion:
      "Resumen del taller: equipos en reparación, listos para entrega, atrasados y entregados en el mes, últimas guías y accesos directos.",
    archivos: [["screens/Panel.tsx", "Calcula y muestra los indicadores del día y las últimas cinco guías."]],
  },
  {
    codigo: "OP-02",
    nombre: "Guías de servicio",
    descripcion:
      "Registro y seguimiento de las guías: cliente, equipo, servicio, técnico, diagnóstico, repuestos, estados y línea de tiempo.",
    archivos: [
      ["screens/Guias.tsx", "Lista las guías con búsqueda por número, cliente, documento o equipo."],
      ["screens/NuevaGuia.tsx", "Registra una guía nueva con cliente, equipo, servicio, técnico, precio y garantía."],
      ["screens/BuscadorCliente.tsx", "Busca al cliente por documento para reutilizar sus datos en una guía nueva."],
      ["screens/DetalleGuia.tsx", "Detalle de la guía: diagnóstico, repuestos, cambio de estado, línea de tiempo e impresión."],
    ],
  },
  {
    codigo: "OP-03",
    nombre: "Tablero del taller",
    descripcion:
      "Vista Kanban con las guías en seis columnas por estado; las tarjetas se arrastran para cambiar el estado.",
    archivos: [["screens/Tablero.tsx", "Carga las guías abiertas, las agrupa por estado y guarda el cambio al arrastrar una tarjeta."]],
  },
  {
    codigo: "OP-04",
    nombre: "Garantías",
    descripcion:
      "Control de garantías abiertas al entregar una guía: vigentes, por vencer en quince días y vencidas.",
    archivos: [["screens/Garantias.tsx", "Filtra y muestra las garantías con su cliente, equipo, guía y fechas de cobertura."]],
  },
  {
    codigo: "OP-05",
    nombre: "Inventario",
    descripcion:
      "Productos, stock mínimo, valor del inventario, kardex, unidades por serie y compras a proveedor.",
    archivos: [
      ["screens/Inventario.tsx", "Lista los productos con sus indicadores de stock, búsqueda y filtros."],
      ["screens/ProductoForm.tsx", "Registra y edita un producto, su precio y su control por cantidad o por serie."],
      ["screens/DetalleProducto.tsx", "Ficha del producto: kardex, unidades por serie, edición y ajuste manual de stock."],
      ["screens/CompraForm.tsx", "Registra una compra a proveedor con líneas, costos y números de serie."],
    ],
  },
  {
    codigo: "OP-06",
    nombre: "Ventas y caja",
    descripcion:
      "Ventas de mostrador, cobro de reparaciones, cotizaciones, cuentas por cobrar, caja del día y lista de precios.",
    archivos: [
      ["screens/Ventas.tsx", "Central del apartado: ventas, cobros, cotizaciones, por cobrar, caja y precios."],
      ["screens/VentaForm.tsx", "Registra una venta con ítems, número de serie, métodos de pago y saldo pendiente."],
      ["screens/CobrarReparacion.tsx", "Cobra una reparación terminada desde su guía y registra los pagos."],
      ["screens/CotizacionForm.tsx", "Crea cotizaciones con dos o tres opciones y las convierte en venta."],
      ["screens/DetalleVenta.tsx", "Muestra el detalle de una venta y permite imprimirla."],
      ["screens/Caja.tsx", "Apertura, movimientos y cierre de caja por método de pago."],
    ],
  },
  {
    codigo: "OP-07",
    nombre: "Indicadores",
    descripcion:
      "Ingresos, cobrado, ticket promedio, gráfico de doce meses, servicios más solicitados, cumplimiento de entregas y equipos que vuelven.",
    archivos: [["screens/Indicadores.tsx", "Calcula los indicadores del período elegido a partir de las guías y las ventas."]],
  },
  {
    codigo: "OP-08",
    nombre: "Ficha del equipo por QR",
    descripcion:
      "Historial del equipo que se abre al escanear su etiqueta: propietario, servicios, garantías e impresión del QR.",
    archivos: [["screens/Equipo.tsx", "Lee el equipo por su identificador, muestra su historial y genera la etiqueta con QR."]],
  },
  {
    codigo: "DATOS",
    nombre: "Capa de datos de la aplicación",
    descripcion:
      "Todas las consultas y operaciones contra la base de datos que usan los apartados.",
    archivos: [
      ["lib/db.ts", "Funciones de datos para clientes, equipos, guías, repuestos, garantías, inventario, compras, ventas, pagos, cotizaciones y caja."],
    ],
  },
  {
    codigo: "BD",
    nombre: "Base de datos (scripts SQL)",
    descripcion:
      "Scripts que se ejecutan en Supabase, en orden, para crear y completar la base de datos del sistema.",
    archivos: [
      ["supabase/001_esquema_inicial.sql", "Crea las 24 tablas, las vistas, los disparadores y las políticas de seguridad."],
      ["supabase/002_datos_iniciales.sql", "Numeración automática de guías y equipos, creación del perfil al registrar un usuario y servicios iniciales."],
      ["supabase/003_operaciones.sql", "Funciones para abrir una guía, guardar el diagnóstico y cambiar el estado de la orden."],
      ["supabase/004_garantias.sql", "Vista de garantías con su estado calculado al día de hoy."],
      ["supabase/005_inventario.sql", "Numeración de compras y funciones para registrar compras, ajustar stock y quitar repuestos."],
      ["supabase/006_ventas.sql", "Numeración y funciones para ventas, pagos, cotizaciones, cierre de caja y sus vistas de resumen."],
    ],
  },
];

/* ---- lectura del código ---- */
const limpiarLinea = (s) =>
  s
    .replace(/\uFEFF/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\t/g, "  ");

const leerArchivo = (ruta) => {
  const completa = join(RAIZ, ruta);
  if (!existsSync(completa)) throw new Error(`No existe el archivo ${ruta}`);
  const texto = readFileSync(completa, "utf8");
  const lineas = texto.split(/\r?\n/);
  if (lineas.length > 0 && lineas[lineas.length - 1] === "") lineas.pop();
  return lineas.map(limpiarLinea);
};

const contenido = new Map();
for (const op of APARTADOS) {
  for (const [ruta] of op.archivos) {
    if (!contenido.has(ruta)) contenido.set(ruta, leerArchivo(ruta));
    if (contenido.get(ruta).length === 0) throw new Error(`El archivo ${ruta} está vacío`);
  }
}

const totalArchivos = contenido.size;
const totalLineas = [...contenido.values()].reduce((n, l) => n + l.length, 0);

/* ---- XML ---- */
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const run = (texto, { bold = false, color = null, size = 20, font = "Calibri" } = {}) =>
  `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${
    bold ? "<w:b/>" : ""
  }${color ? `<w:color w:val="${color}"/>` : ""}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc(
    texto,
  )}</w:t></w:r>`;

const parrafo = (
  runs,
  { align = null, before = 0, after = 0, line = 240, keep = false, salto = false } = {},
) =>
  `<w:p><w:pPr>${keep ? "<w:keepNext/>" : ""}${salto ? "<w:pageBreakBefore/>" : ""}<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>${
    align ? `<w:jc w:val="${align}"/>` : ""
  }</w:pPr>${runs}</w:p>`;

const codigo = (linea) =>
  `<w:p><w:pPr><w:pStyle w:val="Codigo"/></w:pPr><w:r><w:t xml:space="preserve">${esc(
    linea,
  )}</w:t></w:r></w:p>`;

/* ---- tabla del índice ---- */
const ANCHOS = [1650, 3550, 800, 4400];

const celdaIndice = (texto, ancho, { header = false, zebra = false } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${
    header
      ? '<w:shd w:val="clear" w:color="auto" w:fill="0F766E"/>'
      : zebra
        ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F8F7"/>'
        : ""
  }</w:tcPr>${parrafo(
    run(texto, header ? { bold: true, color: "FFFFFF", size: 16 } : { size: 16 }),
    { line: 220 },
  )}</w:tc>`;

const tablaIndice = () => {
  const bordes = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map((lado) => `<w:${lado} w:val="single" w:sz="4" w:space="0" w:color="BFC9C6"/>`)
    .join("");

  const fila = (celdas, { header = false, zebra = false } = {}) =>
    `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${celdas
      .map((t, i) => celdaIndice(t, ANCHOS[i], { header, zebra }))
      .join("")}</w:tr>`;

  const cuerpo = APARTADOS.map((op, i) => {
    const lineas = op.archivos.reduce((n, [ruta]) => n + contenido.get(ruta).length, 0);
    const nombres = op.archivos.map(([ruta]) => ruta.split("/").pop()).join(", ");
    return fila([`${op.codigo} · ${op.nombre}`, nombres, String(lineas), op.descripcion], {
      zebra: i % 2 === 1,
    });
  }).join("");

  return `<w:tbl><w:tblPr><w:tblW w:w="10400" w:type="dxa"/><w:tblBorders>${bordes}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${ANCHOS.map(
    (w) => `<w:gridCol w:w="${w}"/>`,
  ).join("")}</w:tblGrid>${fila(
    ["Apartado", "Archivos", "Líneas", "Función que cumple"],
    { header: true },
  )}${cuerpo}</w:tbl>`;
};

/* ---- cuerpo del documento ---- */
const fecha = new Date().toLocaleDateString("es-PE", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const portada = [
  parrafo(run("Código fuente del sistema", { bold: true, color: "0F766E", size: 44 }), {
    before: 1200,
    after: 60,
  }),
  parrafo(
    run("Sistema de gestión de servicio técnico · ICOMPUTEC", { color: "4B5563", size: 24 }),
    { after: 40 },
  ),
  parrafo(
    run("Anexo de código programado, agrupado por apartado", { color: "6B7280", size: 20 }),
    { after: 40, line: 300 },
  ),
  parrafo(run(fecha, { color: "6B7280", size: 20 }), { after: 360 }),
  parrafo(
    run(
      "Este anexo reúne el código fuente programado del sistema, agrupado por el apartado del menú al que pertenece. Para cada archivo se indica la función que cumple y se muestra su código completo.",
      { color: "374151", size: 20 },
    ),
    { after: 100, line: 300 },
  ),
  parrafo(
    run(
      "El sistema está hecho con React, TypeScript y Supabase. Los apartados se apoyan en una capa de datos compartida (lib/db.ts) y en las funciones de PostgreSQL de la carpeta supabase, que también se incluyen al final.",
      { color: "374151", size: 20 },
    ),
    { after: 100, line: 300 },
  ),
  parrafo(
    run(
      "No se incluyen los componentes genéricos de interfaz (components/ui) ni la capa de demostración (demo), porque no pertenecen a la lógica del sistema.",
      { color: "374151", size: 20 },
    ),
    { after: 100, line: 300 },
  ),
  parrafo(
    run(
      `Contenido: ${APARTADOS.length} apartados, ${totalArchivos} archivos y ${totalLineas.toLocaleString(
        "es-PE",
      )} líneas de código.`,
      { bold: true, color: "0F766E", size: 20 },
    ),
    { after: 240, line: 300 },
  ),
  parrafo(run("Contenido", { bold: true, color: "0F766E", size: 28 }), {
    after: 120,
    keep: true,
  }),
  tablaIndice(),
].join("");

const secciones = APARTADOS.map((op, indice) => {
  const lineasApartado = op.archivos.reduce((n, [ruta]) => n + contenido.get(ruta).length, 0);
  const cabecera = [
    parrafo(run(`${op.codigo} · ${op.nombre}`, { bold: true, color: "0F766E", size: 30 }), {
      before: 0,
      after: 60,
      keep: true,
      salto: indice > 0,
    }),
    parrafo(run(op.descripcion, { color: "4B5563", size: 19 }), {
      after: 40,
      keep: true,
      line: 260,
    }),
    parrafo(
      run(
        `${op.archivos.length} ${op.archivos.length === 1 ? "archivo" : "archivos"} · ${lineasApartado.toLocaleString(
          "es-PE",
        )} líneas`,
        { color: "6B7280", size: 17 },
      ),
      { after: 200, keep: true },
    ),
  ].join("");

  const archivos = op.archivos
    .map(([ruta, descripcion], i) => {
      const lineas = contenido.get(ruta);
      const titulo = [
        parrafo(
          run(ruta, { bold: true, color: "0F172A", size: 21, font: "Consolas" }) +
            run(`   ${lineas.length} líneas`, { color: "6B7280", size: 16 }),
          { before: 0, after: 50, keep: true, salto: i > 0 },
        ),
        parrafo(
          run("Función que cumple: ", { bold: true, color: "0F766E", size: 18 }) +
            run(descripcion, { color: "374151", size: 18 }),
          { after: 140, keep: true, line: 260 },
        ),
      ].join("");
      return titulo + lineas.map(codigo).join("");
    })
    .join("");

  return cabecera + archivos;
}).join("");

const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:body>${portada}${secciones}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="680" w:bottom="720" w:left="680" w:header="360" w:footer="280" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr></w:body>
</w:document>`;

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="es-PE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Codigo"><w:name w:val="Codigo"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="0" w:line="190" w:lineRule="exact"/><w:jc w:val="left"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:noProof/><w:color w:val="1F2937"/><w:sz w:val="15"/><w:szCs w:val="15"/></w:rPr></w:style>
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
  "ICOMPUTEC · Código fuente del sistema · Página ",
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
<dc:title>Código fuente del sistema - ICOMPUTEC</dc:title>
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
const dosHora =
  (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | Math.floor(ahora.getSeconds() / 2);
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
].map(([nombre, contenidoTexto]) => {
  const datos = Buffer.from(contenidoTexto, "utf8");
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
console.log(
  "LISTO",
  SALIDA,
  docx.length,
  "bytes,",
  APARTADOS.length,
  "apartados,",
  totalArchivos,
  "archivos,",
  totalLineas,
  "líneas",
);
