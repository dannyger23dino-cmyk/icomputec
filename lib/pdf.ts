/* Generador mínimo de PDF (sin librerías externas).
   Escribe PDF 1.4 con las fuentes estándar Helvetica / Helvetica-Bold
   y codificación WinAnsi, suficiente para informes y diagnósticos. */

export type TamanoPdf = "A4" | "A6";

type Color = [number, number, number];

type Medidas = {
  margenSup: number;
  margenInf: number;
  margenIzq: number;
  margenDer: number;
  titulo: number;
  subtitulo: number;
  seccion: number;
  cuerpo: number;
  etiqueta: number;
  pie: number;
  interlineado: number;
};

const HOJAS: Record<TamanoPdf, { ancho: number; alto: number }> = {
  A4: { ancho: 595.28, alto: 841.89 },
  A6: { ancho: 297.64, alto: 419.53 },
};

const MEDIDAS: Record<TamanoPdf, Medidas> = {
  A4: {
    margenSup: 46,
    margenInf: 54,
    margenIzq: 46,
    margenDer: 46,
    titulo: 22,
    subtitulo: 10.5,
    seccion: 12,
    cuerpo: 10,
    etiqueta: 8.5,
    pie: 7.5,
    interlineado: 1.38,
  },
  A6: {
    margenSup: 22,
    margenInf: 30,
    margenIzq: 22,
    margenDer: 22,
    titulo: 14,
    subtitulo: 8,
    seccion: 9.2,
    cuerpo: 7.7,
    etiqueta: 6.5,
    pie: 6,
    interlineado: 1.34,
  },
};

const NEGRO: Color = [0.06, 0.06, 0.06];
const GRIS: Color = [0.42, 0.42, 0.42];
const TEAL: Color = [0.059, 0.463, 0.431];

const numero = (n: number) => String(Number(n.toFixed(2)));

const ESPECIALES: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

/** Convierte el texto a caracteres WinAnsi (un carácter = un byte). */
function aWinAnsi(texto: string) {
  let salida = "";
  for (const caracter of texto.normalize("NFC")) {
    const codigo = caracter.codePointAt(0) ?? 63;
    if (codigo === 0x09 || codigo === 0x0a || codigo === 0x0d) {
      salida += " ";
    } else if (codigo >= 0x20 && codigo <= 0x7e) {
      salida += caracter;
    } else if (codigo >= 0xa0 && codigo <= 0xff) {
      salida += String.fromCharCode(codigo);
    } else if (ESPECIALES[codigo] !== undefined) {
      salida += String.fromCharCode(ESPECIALES[codigo]);
    } else {
      salida += "?";
    }
  }
  return salida;
}

const escapar = (texto: string) =>
  aWinAnsi(texto).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

let lienzo: CanvasRenderingContext2D | null = null;

function anchoTexto(texto: string, tamano: number, negrita: boolean) {
  if (typeof document !== "undefined") {
    if (!lienzo) lienzo = document.createElement("canvas").getContext("2d");
    if (lienzo) {
      lienzo.font = `${negrita ? "bold " : ""}${tamano}px Helvetica, Arial, sans-serif`;
      return lienzo.measureText(texto).width;
    }
  }
  return texto.length * tamano * (negrita ? 0.56 : 0.5);
}

function fechaPdf() {
  const d = new Date();
  const dos = (n: number) => String(n).padStart(2, "0");
  const desplazamiento = -d.getTimezoneOffset();
  const signo = desplazamiento >= 0 ? "+" : "-";
  const abs = Math.abs(desplazamiento);
  return (
    `D:${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}` +
    `${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}` +
    `${signo}${dos(Math.floor(abs / 60))}'${dos(abs % 60)}'`
  );
}

export class DocumentoPdf {
  readonly tamano: TamanoPdf;
  readonly archivo: string;
  private readonly hoja: { ancho: number; alto: number };
  private readonly m: Medidas;
  private readonly anchoUtil: number;
  private readonly tituloDoc: string;
  private readonly paginas: string[][] = [[]];
  private cursor: number;

  constructor(opciones: { tamano: TamanoPdf; titulo: string; archivo: string }) {
    this.tamano = opciones.tamano;
    this.hoja = HOJAS[opciones.tamano];
    this.m = MEDIDAS[opciones.tamano];
    this.anchoUtil = this.hoja.ancho - this.m.margenIzq - this.m.margenDer;
    this.tituloDoc = opciones.titulo;
    this.archivo = opciones.archivo;
    this.cursor = this.hoja.alto - this.m.margenSup;
  }

  private actual() {
    return this.paginas[this.paginas.length - 1];
  }

  private nuevaPagina() {
    this.paginas.push([]);
    this.cursor = this.hoja.alto - this.m.margenSup;
  }

  private cabe(alto: number) {
    return this.cursor - alto >= this.m.margenInf;
  }

  private reservar(alto: number) {
    if (!this.cabe(alto)) this.nuevaPagina();
  }

  private escribir(
    x: number,
    lineaBase: number,
    texto: string,
    tamano: number,
    negrita = false,
    color: Color = NEGRO,
  ) {
    const fuente = negrita ? "F2" : "F1";
    this.actual().push(
      `${numero(color[0])} ${numero(color[1])} ${numero(color[2])} rg ` +
        `BT /${fuente} ${numero(tamano)} Tf 1 0 0 1 ${numero(x)} ${numero(lineaBase)} Tm ` +
        `(${escapar(texto)}) Tj ET`,
    );
  }

  private linea(x1: number, y1: number, x2: number, y2: number, color: Color, grosor: number) {
    this.actual().push(
      `${numero(color[0])} ${numero(color[1])} ${numero(color[2])} RG ${numero(grosor)} w ` +
        `${numero(x1)} ${numero(y1)} m ${numero(x2)} ${numero(y2)} l S`,
    );
  }

  private envolver(texto: string, anchoMax: number, tamano: number, negrita = false): string[] {
    const salida: string[] = [];
    for (const parrafo of texto.replace(/\r/g, "").split("\n")) {
      const palabras = parrafo.trim().split(/\s+/).filter(Boolean);
      if (palabras.length === 0) {
        salida.push("");
        continue;
      }
      let linea = "";
      for (const palabra of palabras) {
        const prueba = linea ? `${linea} ${palabra}` : palabra;
        if (anchoTexto(prueba, tamano, negrita) <= anchoMax) {
          linea = prueba;
          continue;
        }
        if (linea) {
          salida.push(linea);
          linea = "";
        }
        if (anchoTexto(palabra, tamano, negrita) <= anchoMax) {
          linea = palabra;
          continue;
        }
        let trozo = "";
        for (const caracter of palabra) {
          if (trozo && anchoTexto(trozo + caracter, tamano, negrita) > anchoMax) {
            salida.push(trozo);
            trozo = caracter;
          } else {
            trozo += caracter;
          }
        }
        linea = trozo;
      }
      if (linea) salida.push(linea);
    }
    return salida;
  }

  salto(puntos = 6) {
    this.cursor -= puntos;
  }

  marca(texto: string) {
    const tam = this.m.etiqueta;
    this.reservar(tam * 2);
    this.escribir(this.m.margenIzq, this.cursor - tam * 0.85, texto, tam, true, TEAL);
    this.cursor -= tam * 1.7;
  }

  titulo(texto: string) {
    const tam = this.m.titulo;
    this.reservar(tam * 1.3);
    this.escribir(this.m.margenIzq, this.cursor - tam * 0.85, texto, tam, true, NEGRO);
    this.cursor -= tam * 1.15;
  }

  subtitulo(texto: string) {
    const tam = this.m.subtitulo;
    this.reservar(tam * 1.6);
    this.escribir(this.m.margenIzq, this.cursor - tam * 0.85, texto, tam, false, GRIS);
    this.cursor -= tam * 1.5;
  }

  regla(color: Color = TEAL, grosor = 1.2) {
    this.reservar(10);
    this.cursor -= 4;
    this.linea(this.m.margenIzq, this.cursor, this.hoja.ancho - this.m.margenDer, this.cursor, color, grosor);
    this.cursor -= this.tamano === "A4" ? 10 : 6;
  }

  seccion(texto: string) {
    const tam = this.m.seccion;
    const lh = this.m.cuerpo * this.m.interlineado;
    this.reservar(tam * 1.5 + lh * 2 + 6);
    this.cursor -= this.tamano === "A4" ? 8 : 5;
    this.escribir(this.m.margenIzq, this.cursor - tam * 0.85, texto, tam, true, TEAL);
    this.cursor -= tam * 1.15;
    this.linea(
      this.m.margenIzq,
      this.cursor,
      this.hoja.ancho - this.m.margenDer,
      this.cursor,
      [0.78, 0.8, 0.8],
      0.6,
    );
    this.cursor -= this.tamano === "A4" ? 6 : 3.5;
  }

  etiqueta(texto: string) {
    const tam = this.m.etiqueta;
    this.reservar(tam * 1.5 + this.m.cuerpo * this.m.interlineado);
    this.escribir(this.m.margenIzq, this.cursor - tam * 0.85, texto, tam, true, GRIS);
    this.cursor -= tam * (this.tamano === "A4" ? 1.55 : 1.45);
  }

  parrafo(texto: string) {
    const tam = this.m.cuerpo;
    const lh = tam * this.m.interlineado;
    const contenido = texto.trim() || "Sin registrar.";
    for (const linea of this.envolver(contenido, this.anchoUtil, tam)) {
      if (!linea) {
        this.cursor -= lh * 0.45;
        continue;
      }
      if (!this.cabe(lh)) this.nuevaPagina();
      this.escribir(this.m.margenIzq, this.cursor - tam * 0.86, linea, tam, false, NEGRO);
      this.cursor -= lh;
    }
  }

  fila(etiqueta: string, valor: string) {
    const col = this.anchoUtil * (this.tamano === "A4" ? 0.28 : 0.31);
    const tam = this.m.cuerpo;
    const lh = tam * this.m.interlineado;
    const tamEtq = this.m.etiqueta;
    const lineas = this.envolver(valor.trim() || "—", this.anchoUtil - col, tam);
    const espacio = this.tamano === "A4" ? 2.4 : 1.5;

    if (!this.cabe(Math.max(lh, lineas.length * lh) + espacio)) this.nuevaPagina();
    const base = this.cursor - tam * 0.86;
    this.escribir(
      this.m.margenIzq,
      base + (tam - tamEtq) * 0.86,
      etiqueta,
      tamEtq,
      true,
      GRIS,
    );
    lineas.forEach((linea, i) => {
      if (i > 0 && !this.cabe(lh)) this.nuevaPagina();
      const lineaBase = i === 0 ? base : this.cursor - tam * 0.86;
      this.escribir(this.m.margenIzq + col, lineaBase, linea, tam, false, NEGRO);
      this.cursor -= lh;
    });
    this.cursor -= espacio;
  }

  bloqueFirma(nombre: string) {
    const tam = this.m.cuerpo;
    const lh = tam * this.m.interlineado;
    const tamEtq = tam * 0.8;
    const x = this.m.margenIzq;
    const limpio = nombre.trim() || "Sin asignar";

    if (this.tamano === "A4") {
      const espacioFirma = 32;
      this.reservar(this.m.seccion * 1.5 + lh * 1.5 + espacioFirma + tam * 2.2);
      this.seccion("Técnico encargado");
      this.fila("Nombre", limpio);
      this.salto(espacioFirma);
      this.linea(x, this.cursor, x + 190, this.cursor, NEGRO, 0.8);
      this.cursor -= tam * 1.15;
      this.escribir(x, this.cursor, "Firma del técnico encargado", tamEtq, false, GRIS);
      this.cursor -= tam * 1.6;
      return;
    }

    // A6: bloque compacto para conservar el documento en una sola página.
    const espacioFirma = 10;
    this.reservar(2 + lh + espacioFirma + tam * 0.92);
    this.cursor -= 2;
    const etiqueta = "TÉCNICO ENCARGADO";
    const anchoEtq = anchoTexto(etiqueta, tamEtq, true);
    this.escribir(x, this.cursor - tamEtq * 0.85, etiqueta, tamEtq, true, GRIS);
    this.escribir(x + anchoEtq + 5, this.cursor - tam * 0.86, limpio, tam, true, NEGRO);
    this.cursor -= lh;
    this.salto(espacioFirma);
    this.linea(x, this.cursor, x + 128, this.cursor, NEGRO, 0.8);
    this.cursor -= tam * 0.92;
    this.escribir(x, this.cursor, "Firma del técnico encargado", tamEtq * 0.9, false, GRIS);
    this.cursor -= tam * 1.1;
  }

  /** Dibuja la matriz del QR (módulos oscuros) centrada en la hoja. */
  codigoQr(qr: { size: number; data: Uint8Array }, lado: number, url: string, etiqueta: string) {
    const tamPie = this.m.pie;
    const alto = lado + 10 + tamPie * 4.2;
    this.reservar(alto);
    const x = (this.hoja.ancho - lado) / 2;
    const y = this.cursor - lado;
    const ops: string[] = [
      `1 1 1 rg ${numero(x - 4)} ${numero(y - 4)} ${numero(lado + 8)} ${numero(lado + 8)} re f`,
      "0 0 0 rg",
    ];
    const mod = lado / qr.size;
    for (let fila = 0; fila < qr.size; fila++) {
      for (let col = 0; col < qr.size; col++) {
        if (qr.data[fila * qr.size + col]) {
          ops.push(
            `${numero(x + col * mod)} ${numero(y + lado - (fila + 1) * mod)} ` +
              `${numero(mod + 0.12)} ${numero(mod + 0.12)} re`,
          );
        }
      }
    }
    ops.push("f");
    this.actual().push(ops.join(" "));
    this.cursor = y - 8;

    const anchoUrl = anchoTexto(url, tamPie, false);
    this.escribir((this.hoja.ancho - anchoUrl) / 2, this.cursor, url, tamPie, false, GRIS);
    this.cursor -= tamPie * 1.7;
    const anchoEtq = anchoTexto(etiqueta, tamPie, false);
    this.escribir((this.hoja.ancho - anchoEtq) / 2, this.cursor, etiqueta, tamPie, false, NEGRO);
    this.cursor -= tamPie * 1.8;
  }

  private piePagina(indice: number, total: number): string[] {
    const tam = this.m.pie;
    const y = this.m.margenInf * 0.45;
    const lineaY = y + tam * 1.9;
    const ops: string[] = [];
    ops.push(
      `0.78 0.8 0.8 RG 0.5 w ${numero(this.m.margenIzq)} ${numero(lineaY)} m ` +
        `${numero(this.hoja.ancho - this.m.margenDer)} ${numero(lineaY)} l S`,
    );
    const izquierda = this.tamano === "A4" ? `ICOMPUTEC · ${this.tituloDoc}` : "ICOMPUTEC";
    ops.push(
      `0.45 0.45 0.45 rg BT /F1 ${numero(tam)} Tf 1 0 0 1 ${numero(this.m.margenIzq)} ${numero(y)} Tm ` +
        `(${escapar(izquierda)}) Tj ET`,
    );
    const derecha = `Página ${indice + 1} de ${total}`;
    const x = this.hoja.ancho - this.m.margenDer - anchoTexto(derecha, tam, false);
    ops.push(
      `0.45 0.45 0.45 rg BT /F1 ${numero(tam)} Tf 1 0 0 1 ${numero(x)} ${numero(y)} Tm ` +
        `(${escapar(derecha)}) Tj ET`,
    );
    return ops;
  }

  generar(): Uint8Array {
    const total = this.paginas.length;
    const contenidos = this.paginas.map((ops, i) =>
      [...ops, ...this.piePagina(i, total)].join("\n"),
    );
    const totalObjetos = 5 + contenidos.length * 2;
    let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
    const posiciones: string[] = [];

    const objeto = (n: number, cuerpo: string) => {
      posiciones[n] = String(pdf.length).padStart(10, "0");
      pdf += `${n} 0 obj\n${cuerpo}\nendobj\n`;
    };

    objeto(1, "<< /Type /Catalog /Pages 2 0 R >>");
    const hijos = contenidos.map((_, i) => `${6 + i * 2} 0 R`).join(" ");
    objeto(2, `<< /Type /Pages /Kids [${hijos}] /Count ${contenidos.length} >>`);
    objeto(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objeto(
      4,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    );
    objeto(
      5,
      `<< /Title (${escapar(this.tituloDoc)}) /Author (ICOMPUTEC) /Creator (ICOMPUTEC) ` +
        `/Producer (ICOMPUTEC) /CreationDate (${fechaPdf()}) >>`,
    );

    contenidos.forEach((contenido, i) => {
      const nPagina = 6 + i * 2;
      objeto(
        nPagina,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${numero(this.hoja.ancho)} ${numero(this.hoja.alto)}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${nPagina + 1} 0 R >>`,
      );
      objeto(
        nPagina + 1,
        `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
      );
    });

    const inicioXref = pdf.length;
    pdf += `xref\n0 ${totalObjetos + 1}\n0000000000 65535 f \n`;
    for (let n = 1; n <= totalObjetos; n++) pdf += `${posiciones[n]} 00000 n \n`;
    pdf +=
      `trailer\n<< /Size ${totalObjetos + 1} /Root 1 0 R /Info 5 0 R >>\n` +
      `startxref\n${inicioXref}\n%%EOF\n`;

    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
    return bytes;
  }
}

export function descargarPdf(bytes: Uint8Array, archivo: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = archivo;
  enlace.rel = "noopener";
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
